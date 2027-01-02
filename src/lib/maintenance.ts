import { getDb, inTransaction } from "./db";
import { canonicalInstitution } from "./ingest/universities";
import { reapplyApprovedClaims } from "./moderation";
import { aoeToday } from "./shared/dates";

const DAY = 86_400_000;
const daysAgo = (n: number, now: Date) => new Date(now.getTime() - n * DAY).toISOString();

/** Closes openings whose deadline has passed, or that nobody has confirmed lately. */
export function closeStaleVacancies(now: Date = new Date()): { expired: number; unconfirmed: number } {
  const db = getDb();
  const iso = now.toISOString();
  const expired = db
    .prepare(
      `UPDATE vacancies SET status = 'closed', closed_at = ?, closed_reason = 'deadline passed'
       WHERE status = 'open' AND deadline IS NOT NULL AND substr(deadline, 1, 10) < ?`
    )
    .run(iso, aoeToday(now)).changes;
  const unconfirmed = db
    .prepare(
      `UPDATE vacancies SET status = 'closed', closed_at = ?, closed_reason = 'not confirmed for 45 days'
       WHERE status = 'open' AND source = 'lab-crawler'
         AND COALESCE(last_seen_at, detected_at) < ?`
    )
    .run(iso, daysAgo(45, now)).changes;
  const community = db
    .prepare(
      `UPDATE vacancies SET status = 'closed', closed_at = ?, closed_reason = 'listed for 180 days'
       WHERE status = 'open' AND source = 'community' AND deadline IS NULL AND updated_at < ?`
    )
    .run(iso, daysAgo(180, now)).changes;
  return { expired: Number(expired), unconfirmed: Number(unconfirmed) + Number(community) };
}

let lastHousekeeping = 0;

/** Cheap enough to call on every request; does real work at most hourly. */
export function housekeeping() {
  if (Date.now() - lastHousekeeping < 3600_000) return;
  lastHousekeeping = Date.now();
  closeStaleVacancies();
}

async function inspireJobStatus(id: string): Promise<"open" | "closed" | "unknown"> {
  try {
    const res = await fetch(`https://inspirehep.net/api/jobs/${id}?fields=status,deadline_date`, {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json" },
    });
    if (res.status === 404 || res.status === 410) return "closed";
    if (!res.ok) return "unknown";
    const status = ((await res.json()) as { metadata?: { status?: string } }).metadata?.status;
    return status ? (status === "open" ? "open" : "closed") : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * The INSPIRE feed only returns the newest jobs, so older ones drop out of it
 * while still open. Ask about those individually instead of guessing.
 */
export async function reconcileInspireVacancies(
  options: { limit?: number; lookup?: typeof inspireJobStatus } = {}
): Promise<{ checked: number; closed: number }> {
  const db = getDb();
  const lookup = options.lookup ?? inspireJobStatus;
  const since = daysAgo(0.5, new Date());
  const rows = db
    .prepare(
      `SELECT id, source_url FROM vacancies
       WHERE status = 'open' AND source = 'inspire-hep' AND COALESCE(last_seen_at, '') < ?
       ORDER BY last_seen_at ASC LIMIT ?`
    )
    .all<{ id: string; source_url: string | null }>(since, options.limit ?? 120);

  const byJob = new Map<string, string[]>();
  for (const row of rows) {
    const jobId = row.source_url?.match(/\/jobs\/(\d+)/)?.[1];
    if (jobId) byJob.set(jobId, [...(byJob.get(jobId) ?? []), row.id]);
  }
  let closed = 0;
  const queue = Array.from(byJob);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const status = await lookup(job[0]);
        if (status === "unknown") continue;
        const now = new Date().toISOString();
        for (const id of job[1]) {
          if (status === "open") {
            db.prepare(`UPDATE vacancies SET last_seen_at = ? WHERE id = ?`).run(now, id);
          } else {
            db.prepare(
              `UPDATE vacancies SET status = 'closed', closed_at = ?, closed_reason = 'closed by the institution' WHERE id = ?`
            ).run(now, id);
            closed++;
          }
        }
      }
    })
  );
  return { checked: byJob.size, closed };
}

export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\b(?:prof|professor|dr|mr|mrs|ms)\b\.?/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

interface PersonRow {
  id: string;
  name: string;
  email: string | null;
  orcid: string | null;
  lab_url: string | null;
  homepage_url: string | null;
  institution_id: string | null;
  subfields: string;
  research_summary: string | null;
  created_at: string;
}

/**
 * Merges records of one person, e.g. someone listed by two departments.
 * Namesakes are common, so the same name alone is never enough: the records
 * must also share an ORCID iD, an email address or a personal page.
 */
export function mergeDuplicateScientists(): number {
  const db = getDb();
  const people = db
    .prepare(
      `SELECT id, name, email, orcid, lab_url, homepage_url, institution_id, subfields,
              research_summary, created_at
       FROM scientists ORDER BY created_at ASC, id ASC`
    )
    .all<PersonRow>();

  const keepers = new Map<string, PersonRow>();
  const merges: Array<[keep: PersonRow, drop: PersonRow]> = [];
  for (const p of people) {
    const name = normalizeName(p.name);
    if (!name) continue;
    const keys = [
      p.orcid && `orcid:${p.orcid}`,
      p.email && `email:${p.email.toLowerCase()}`,
      p.lab_url && `url:${p.lab_url.replace(/\/+$/, "")}`,
      p.homepage_url && `url:${p.homepage_url.replace(/\/+$/, "")}`,
    ]
      .filter((k): k is string => Boolean(k))
      .map((k) => `${name}|${k}`);
    const keeper = keys.map((k) => keepers.get(k)).find(Boolean);
    if (keeper) merges.push([keeper, p]);
    for (const k of keys) if (!keepers.has(k)) keepers.set(k, keeper ?? p);
  }
  const byId = new Map(people.map((p) => [p.id, p]));
  const merged = new Set(merges.flat().map((p) => p.id));
  for (const [keep, drop] of pairsAcrossSources()) {
    if (!merged.has(keep) && !merged.has(drop)) merges.push([byId.get(keep)!, byId.get(drop)!]);
  }

  inTransaction(() => {
    for (const [keep, drop] of merges) {
      let subfields: string[] = [];
      try {
        subfields = Array.from(
          new Set([
            ...(JSON.parse(keep.subfields) as string[]),
            ...(JSON.parse(drop.subfields) as string[]),
          ])
        ).slice(0, 5);
      } catch {
        // keep the original list
      }
      if (subfields.length) keep.subfields = JSON.stringify(subfields);
      db.prepare(
        `UPDATE scientists SET
           subfields = ?,
           email = COALESCE(email, ?), orcid = COALESCE(orcid, ?),
           lab_url = COALESCE(lab_url, ?), homepage_url = COALESCE(homepage_url, ?),
           research_summary = COALESCE(research_summary, ?)
         WHERE id = ?`
      ).run(
        keep.subfields, drop.email, drop.orcid, drop.lab_url, drop.homepage_url,
        drop.research_summary, keep.id
      );
      // Openings found on both records' pages are the same openings.
      db.prepare(
        `DELETE FROM vacancies WHERE scientist_id = ? AND source = 'lab-crawler'
           AND degree_level IN (SELECT degree_level FROM vacancies WHERE scientist_id = ? AND source = 'lab-crawler')`
      ).run(drop.id, keep.id);
      db.prepare(`UPDATE vacancies SET scientist_id = ?, scientist_name = ? WHERE scientist_id = ?`).run(
        keep.id, keep.name, drop.id
      );
      db.prepare(`UPDATE webpage_updates SET scientist_id = ? WHERE scientist_id = ?`).run(keep.id, drop.id);
      db.prepare(
        `UPDATE OR IGNORE bookmarks SET item_id = ? WHERE item_type = 'scientist' AND item_id = ?`
      ).run(keep.id, drop.id);
      db.prepare(`DELETE FROM bookmarks WHERE item_type = 'scientist' AND item_id = ?`).run(drop.id);
      db.prepare(`UPDATE moderation_queue SET scientist_id = ? WHERE scientist_id = ?`).run(keep.id, drop.id);
      db.prepare(`DELETE FROM scientists WHERE id = ?`).run(drop.id);
    }
  });
  return merges.length;
}

interface ListedPerson {
  id: string;
  name: string;
  source: string;
  primary_field: string;
  institution_name: string | null;
}

/** "Matthew F. Bush" and "Matthew Bush" give the same key; "M. Bush" gives none. */
export function nameKey(name: string): string | null {
  const words = normalizeName(name).split(" ").filter((w) => [...w].length > 1);
  return words.length >= 2 ? words.join(" ") : null;
}

/** Gives every university one name and one record, whatever its members call it. */
export function unifyInstitutions(): number {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT DISTINCT institution_name AS name, country_code AS country, institution_id AS id
       FROM scientists WHERE institution_name IS NOT NULL`
    )
    .all<{ name: string; country: string; id: string | null }>();
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = `${row.country}|${canonicalInstitution(row.name).toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  let changed = 0;
  inTransaction(() => {
    for (const group of groups.values()) {
      const name = canonicalInstitution(group[0].name);
      // Records from our own university lists ("jp:kyoto") have exact coordinates.
      const ids = group.map((r) => r.id).filter((id): id is string => Boolean(id));
      const id = ids.find((x) => /^[a-z]{2}:/.test(x)) ?? ids[0] ?? null;
      for (const row of group) {
        if (row.name === name && row.id === id) continue;
        changed += Number(
          db
            .prepare(
              `UPDATE scientists SET institution_name = ?, institution_id = ?
               WHERE institution_name = ? AND country_code = ? AND institution_id IS ?`
            )
            .run(name, id, row.name, row.country, row.id).changes
        );
      }
    }
  });
  return changed;
}

/**
 * Someone in the ORCID registry who is also in their department's directory.
 * Same full name, same university and same field, in two different sources.
 */
function pairsAcrossSources(): Array<[keep: string, drop: string]> {
  const people = getDb()
    .prepare(
      `SELECT id, name, source, primary_field, institution_name FROM scientists
       WHERE source IN ('orcid-registry', 'global-dept-directory', 'india-dept-directory')
       ORDER BY created_at, id`
    )
    .all<ListedPerson>();
  const groups = new Map<string, ListedPerson[]>();
  for (const p of people) {
    const name = nameKey(p.name);
    if (!name || !p.institution_name) continue;
    const key = [name, p.institution_name, p.primary_field].join("|");
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.values()]
    .filter((g) => g.length === 2 && g[0].source !== g[1].source)
    .map((g) => [g[0].id, g[1].id]);
}

const OFFICE_ADDRESS =
  /^(?:.*[._-])?(?:admin\w*|office\w*|info|contact|secretar\w*|head|hod\w*|dean\w*|director\w*|dept|department|chair|webmaster|support|help|enquir\w*|inquir\w*|reception|assistant)(?:[._-].*)?$|^\w+admin$/i;

/**
 * Marks addresses that reach an office or assistant rather than the person,
 * so nobody writes "Dear Prof. X" to an inbox shared by nine people.
 */
export function classifyEmails(): number {
  const db = getDb();
  const rows = db
    .prepare(`SELECT id, name, email, email_kind FROM scientists WHERE email IS NOT NULL AND email != ''`)
    .all<{ id: string; name: string; email: string; email_kind: string }>();
  const people = new Map<string, Set<string>>();
  for (const r of rows) {
    const key = r.email.toLowerCase();
    if (!people.has(key)) people.set(key, new Set());
    people.get(key)!.add(normalizeName(r.name));
  }
  let shared = 0;
  inTransaction(() => {
    for (const r of rows) {
      const local = r.email.split("@")[0].toLowerCase();
      let kind = "direct";
      if (OFFICE_ADDRESS.test(local)) kind = "shared";
      else if (people.get(r.email.toLowerCase())!.size > 1) {
        // A shared address may still belong to one of the people using it.
        const surname = normalizeName(r.name).split(" ").pop() || "";
        kind = surname.length >= 4 && local.replace(/[^a-z]/g, "").includes(surname) ? "direct" : "shared";
      }
      if (kind === "shared") shared++;
      if (kind !== r.email_kind) {
        db.prepare(`UPDATE scientists SET email_kind = ? WHERE id = ?`).run(kind, r.id);
      }
    }
    db.exec(
      `UPDATE vacancies SET contact_email = NULL WHERE source = 'lab-crawler' AND scientist_id IN
         (SELECT id FROM scientists WHERE email_kind = 'shared')`
    );
  });
  return shared;
}

/**
 * The database now lives on between runs, so people who left their institute
 * have to be removed. Every sync refreshes `updated_at` of everyone still listed.
 */
export function pruneDepartedScientists(now: Date = new Date()): number {
  const db = getDb();
  const listed = `'india-dept-directory', 'global-dept-directory'`;
  return Number(
    db
      .prepare(
        `DELETE FROM scientists
         WHERE ((source IN (${listed}) AND updated_at < ?)
             OR (source NOT IN (${listed}, 'community') AND updated_at < ?))
           AND id NOT IN (SELECT scientist_id FROM moderation_queue WHERE status = 'approved' AND scientist_id IS NOT NULL)
           AND id NOT IN (SELECT scientist_id FROM vacancies WHERE status = 'open' AND scientist_id IS NOT NULL)`
      )
      .run(daysAgo(45, now), daysAgo(180, now)).changes
  );
}

/** Keeps the saved database small: old log entries and long-closed openings go. */
export function trimHistory(now: Date = new Date()) {
  const db = getDb();
  db.prepare(`DELETE FROM webpage_updates WHERE detected_at < ?`).run(daysAgo(365, now));
  db.prepare(`DELETE FROM sync_runs WHERE started_at < ?`).run(daysAgo(90, now));
  db.prepare(`DELETE FROM vacancies WHERE status = 'closed' AND COALESCE(closed_at, updated_at) < ?`).run(
    daysAgo(365, now)
  );
}

/** Removes what earlier versions stored from sources that turned out unreliable. */
function dropUnreliableImports() {
  const db = getDb();
  // Now imported once each as "inspire-job:…".
  db.prepare(`DELETE FROM vacancies WHERE id LIKE 'inspire-mf:%'`).run();
  // Guessed titles, and no way to reach the person.
  db.prepare(
    `DELETE FROM scientists WHERE source IN ('orcid', 'orcid+ror', 'europepmc+ror', 'inspire-hep+ror')
       AND id NOT IN (SELECT scientist_id FROM vacancies WHERE scientist_id IS NOT NULL)`
  ).run();
  // A job advert or the front page of a university is not somebody's lab page.
  db.prepare(
    `UPDATE scientists SET lab_url = NULL WHERE lab_url IS NOT NULL AND (id LIKE 'contact:%'
       OR RTRIM(lab_url, '/') IN (SELECT RTRIM(website_url, '/') FROM institutions WHERE website_url IS NOT NULL))`
  ).run();
}

/** Clean-up that has to follow every import of outside data. */
export function tidyAfterSync() {
  dropUnreliableImports();
  unifyInstitutions();
  const merged = mergeDuplicateScientists();
  reapplyApprovedClaims();
  const sharedEmails = classifyEmails();
  const departed = pruneDepartedScientists();
  trimHistory();
  return { merged, sharedEmails, departed, ...closeStaleVacancies() };
}
