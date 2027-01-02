import crypto from "node:crypto";
import { getDb, inTransaction } from "../db";
import { createRobotsChecker } from "../net/robots";
import { safeFetch, type SafeFetchOptions, type SafeFetchResult } from "../net/safe-fetch";
import {
  EXTRACTOR_VERSION,
  comparableText,
  extractHtmlMetadataAndText,
  extractVacanciesFromText,
  findAddedLines,
  type ExtractedVacancy,
} from "./extractor";

interface Target {
  id: string;
  name: string;
  primary_field: string;
  subfields: string;
  institution_id: string | null;
  institution_name: string | null;
  country: string;
  country_code: string;
  city: string | null;
  email: string | null;
  email_kind: string;
  homepage_url: string | null;
  lab_url: string | null;
}

interface SnapshotRow {
  url: string;
  etag: string | null;
  last_modified: string | null;
  content_hash: string | null;
  last_text: string | null;
  discovered_links: string;
  extractor_version: number;
}

export type CrawlStatus =
  | "baseline"
  | "unchanged"
  | "changed"
  | "unreachable"
  | "skipped_robots";

export interface PageCrawlOutcome {
  scientistId: string;
  scientistName: string;
  url: string;
  status: CrawlStatus;
  httpStatus: number | null;
  vacanciesDetected: number;
  vacanciesClosed: number;
  discoveredSubpages: string[];
  summary: string;
}

export interface CrawlRunSummary {
  runId: string;
  checked: number;
  /** Pages seen for the first time; there is nothing to compare them with yet. */
  baselined: number;
  changed: number;
  unchanged: number;
  unreachable: number;
  skippedRobots: number;
  vacanciesExtracted: number;
  vacanciesClosed: number;
  outcomes: PageCrawlOutcome[];
}

export interface CrawlOptions {
  scientistId?: string;
  limit?: number;
  concurrency?: number;
  /** Stop starting new pages after this long. */
  timeBudgetMs?: number;
  /** Tests only. */
  fetchOptions?: SafeFetchOptions;
  hostDelayMs?: number;
}

const MAX_STORED_TEXT = 20_000;

function crawlableUrl(sci: Target): string | null {
  for (const url of [sci.lab_url, sci.homepage_url]) {
    if (!url || !/^https?:\/\//i.test(url)) continue;
    // Profile pages on these services are apps without readable HTML.
    if (/^https?:\/\/(?:www\.)?(?:orcid\.org|inspirehep\.net)\//i.test(url)) continue;
    return url;
  }
  return null;
}

/**
 * Picks pages so that every lab gets its turn: pages with openings that have
 * not been confirmed for a day, then never-visited pages, then the oldest.
 */
export function selectCrawlTargets(limit: number, now: Date = new Date()): Target[] {
  const dayAgo = new Date(now.getTime() - 20 * 3600_000).toISOString();
  return getDb()
    .prepare(
      `
      WITH shared AS (
        -- One address listed for several people is a department page, and
        -- its openings cannot be credited to any one of them.
        SELECT lab_url FROM scientists
        WHERE lab_url IS NOT NULL
        GROUP BY lab_url HAVING COUNT(DISTINCT LOWER(name)) > 1
      )
      SELECT s.id, s.name, s.primary_field, s.subfields, s.institution_id,
             s.institution_name, s.country, s.country_code, s.city, s.email,
             s.email_kind, s.homepage_url, s.lab_url
      FROM scientists s
      WHERE s.lab_url LIKE 'http%'
        AND s.lab_url NOT LIKE '%orcid.org/%'
        AND s.lab_url NOT LIKE '%inspirehep.net/%'
        AND s.lab_url NOT LIKE '%#%'
        AND s.lab_url NOT IN (SELECT lab_url FROM shared)
      ORDER BY
        CASE
          WHEN s.last_crawled_at < ? AND EXISTS (
            SELECT 1 FROM vacancies v
            WHERE v.scientist_id = s.id AND v.status = 'open' AND v.source = 'lab-crawler'
          ) THEN 0
          ELSE 1
        END,
        s.last_crawled_at IS NOT NULL,
        s.last_crawled_at ASC,
        s.id
      LIMIT ?
    `
    )
    .all<Target>(dayAgo, limit)
    .map((r) => ({ ...r }));
}

/** Runs tasks for one host one after another, with a pause in between. */
function createHostQueue(delayMs: number) {
  const tails = new Map<string, Promise<unknown>>();
  return function enqueue<T>(url: string, task: () => Promise<T>): Promise<T> {
    const host = new URL(url).host;
    const run = (tails.get(host) ?? Promise.resolve()).then(task);
    tails.set(
      host,
      run.then(
        () => new Promise((r) => setTimeout(r, delayMs)),
        () => undefined
      )
    );
    return run;
  };
}

interface FetchedPage {
  kind: "html" | "not_modified" | "gone" | "unreachable" | "robots";
  httpStatus: number | null;
  title: string;
  excerpt: string;
  text: string;
  vacancies: ExtractedVacancy[];
  links: string[];
  etag: string | null;
  lastModified: string | null;
  /** False when a linked recruitment page could not be read this time. */
  complete: boolean;
}

const sha = (algo: "sha1" | "sha256", text: string, length: number) =>
  crypto.createHash(algo).update(text).digest("hex").slice(0, length);

const header = (res: SafeFetchResult, name: string) => {
  const v = res.headers[name];
  return (Array.isArray(v) ? v[0] : v) || null;
};

const isHtml = (res: SafeFetchResult) =>
  res.status >= 200 && res.status < 300 && /html/i.test(header(res, "content-type") || "text/html");

export async function crawlScientistWebpages(
  options: CrawlOptions = {}
): Promise<CrawlRunSummary> {
  const db = getDb();
  const startedAt = Date.now();
  const now = new Date().toISOString();
  const runId = `crawl_${startedAt}_${crypto.randomBytes(3).toString("hex")}`;
  const limit = Math.min(2000, Math.max(1, Math.floor(options.limit ?? 8)));
  const concurrency = Math.min(24, Math.max(1, options.concurrency ?? 6));
  const timeBudgetMs = options.timeBudgetMs ?? 20 * 60_000;
  const fetchOptions = options.fetchOptions ?? {};

  db.prepare(
    `INSERT INTO sync_runs (id, source, status, started_at) VALUES (?, 'webpage-monitor', 'running', ?)`
  ).run(runId, now);

  const targets = options.scientistId
    ? db
        .prepare(
          `SELECT id, name, primary_field, subfields, institution_id, institution_name, country,
                  country_code, city, email, email_kind, homepage_url, lab_url
           FROM scientists WHERE id = ?`
        )
        .all<Target>(options.scientistId)
        .map((r) => ({ ...r }))
    : selectCrawlTargets(limit);

  const checkRobots = createRobotsChecker(fetchOptions);
  const isAllowed = async (url: string) => (await checkRobots(url)) === "allowed";
  const onHost = createHostQueue(options.hostDelayMs ?? 400);
  const getSnapshot = db.prepare(`SELECT * FROM page_snapshots WHERE scientist_id = ?`);

  const get = (url: string, headers: Record<string, string> = {}) =>
    onHost(url, () =>
      safeFetch(url, { ...fetchOptions, headers, allowRedirect: isAllowed })
    );

  async function fetchPage(sci: Target, url: string, snap?: SnapshotRow): Promise<FetchedPage> {
    const empty: FetchedPage = {
      kind: "unreachable",
      httpStatus: null,
      title: "",
      excerpt: "",
      text: "",
      vacancies: [],
      links: [],
      etag: null,
      lastModified: null,
      complete: false,
    };
    const verdict = await checkRobots(url);
    if (verdict !== "allowed") {
      return { ...empty, kind: verdict === "unreachable" ? "unreachable" : "robots" };
    }

    // "Not modified" only speaks for this page, so ask for it only when no
    // linked recruitment page needs checking as well.
    const headers: Record<string, string> = {};
    if (
      snap &&
      snap.url === url &&
      snap.extractor_version === EXTRACTOR_VERSION &&
      snap.discovered_links === "[]"
    ) {
      if (snap.etag) headers["If-None-Match"] = snap.etag;
      if (snap.last_modified) headers["If-Modified-Since"] = snap.last_modified;
    }
    const res = await get(url, headers);
    const base = { ...empty, httpStatus: res.status || null };
    if (res.status === 304) return { ...base, kind: "not_modified", complete: true };
    if (res.status === 404 || res.status === 410) return { ...base, kind: "gone" };
    if (!isHtml(res) || !res.body) return base;

    let subfields: string[] = [];
    try {
      subfields = JSON.parse(sci.subfields || "[]");
    } catch {
      // fall back below
    }
    const fallback = subfields[0] || sci.primary_field || "General";
    const field = sci.primary_field || "Physics";

    const page = extractHtmlMetadataAndText(res.body, res.url);
    const vacancies = extractVacanciesFromText(page.text, res.url, fallback, { field });
    let text = page.text;
    let complete = true;

    // Other people's pages on a shared site must not be credited to this one.
    const home = new URL(res.url);
    const ownFolder =
      home.pathname.match(/^\/(?:~[^/]+|(?:people|faculty|staff|users?|home|view)\/[^/]+)\//i)?.[0] ??
      home.pathname.replace(/[^/]*$/, "");
    const links = page.candidateLinks.filter((l) => new URL(l).pathname.startsWith(ownFolder));

    if (links[0]) {
      if (await isAllowed(links[0])) {
        const sub = await get(links[0]);
        if (isHtml(sub) && sub.body) {
          const subPage = extractHtmlMetadataAndText(sub.body, sub.url);
          text = `${text}\n${subPage.text}`;
          for (const vac of extractVacanciesFromText(subPage.text, sub.url, fallback, { field })) {
            // The dedicated page is the better source for a level listed twice.
            const i = vacancies.findIndex((v) => v.degree_level === vac.degree_level);
            if (i >= 0) vacancies[i] = vac;
            else vacancies.push(vac);
          }
        } else if (sub.status !== 404 && sub.status !== 410) complete = false;
      }
    }

    return {
      kind: "html",
      httpStatus: res.status,
      title: page.title,
      excerpt: page.description || page.text.replace(/\s+/g, " ").slice(0, 280),
      text: text.slice(0, MAX_STORED_TEXT),
      vacancies,
      links,
      etag: header(res, "etag"),
      lastModified: header(res, "last-modified"),
      complete,
    };
  }

  const outcomes: PageCrawlOutcome[] = [];

  async function visit(sci: Target) {
    const url = crawlableUrl(sci);
    if (!url) return;
    const snap = getSnapshot.get<SnapshotRow>(sci.id);
    let page: FetchedPage;
    try {
      page = await fetchPage(sci, url, snap);
    } catch (err) {
      // One odd page must never end the run for everyone else.
      console.warn(`Crawl of ${url} failed:`, err instanceof Error ? err.message : err);
      return;
    }
    outcomes.push(inTransaction(() => storeVisit(sci, url, page, snap, now)));
  }

  let next = 0;
  async function worker() {
    while (next < targets.length && Date.now() - startedAt < timeBudgetMs) {
      await visit(targets[next++]);
    }
  }

  try {
    await Promise.all(Array.from({ length: concurrency }, worker));
  } catch (err) {
    db.prepare(`UPDATE sync_runs SET status = 'failed', notes = ?, finished_at = ? WHERE id = ?`).run(
      err instanceof Error ? err.message : "Crawl failed",
      new Date().toISOString(),
      runId
    );
    throw err;
  }

  const count = (s: CrawlStatus) => outcomes.filter((o) => o.status === s).length;
  const summary: CrawlRunSummary = {
    runId,
    checked: outcomes.length,
    baselined: count("baseline"),
    changed: count("changed"),
    unchanged: count("unchanged"),
    unreachable: count("unreachable"),
    skippedRobots: count("skipped_robots"),
    vacanciesExtracted: outcomes.reduce((n, o) => n + o.vacanciesDetected, 0),
    vacanciesClosed: outcomes.reduce((n, o) => n + o.vacanciesClosed, 0),
    outcomes,
  };
  db.prepare(
    `UPDATE sync_runs SET status = 'completed', vacancies_added = ?, notes = ?, finished_at = ? WHERE id = ?`
  ).run(
    summary.vacanciesExtracted,
    `Checked ${summary.checked} pages (${summary.baselined} first visits, ${summary.changed} changed, ${summary.unchanged} unchanged, ${summary.unreachable} unreachable)`,
    new Date().toISOString(),
    runId
  );
  return summary;
}

function logUpdate(sciId: string, url: string, type: string, summary: string, now: string) {
  getDb()
    .prepare(
      `INSERT INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(`upd_crawl_${crypto.randomBytes(8).toString("hex")}`, sciId, url, type, summary, now);
}

function storeVisit(
  sci: Target,
  url: string,
  page: FetchedPage,
  snap: SnapshotRow | undefined,
  now: string
): PageCrawlOutcome {
  const db = getDb();
  const outcome: PageCrawlOutcome = {
    scientistId: sci.id,
    scientistName: sci.name,
    url,
    status: "unreachable",
    httpStatus: page.httpStatus,
    vacanciesDetected: 0,
    vacanciesClosed: 0,
    discoveredSubpages: page.links,
    summary: "",
  };
  const markVisited = (status: "active" | "unreachable") =>
    db
      .prepare(`UPDATE scientists SET last_crawled_at = ?, webpage_status = ? WHERE id = ?`)
      .run(now, status, sci.id);
  const touchSnapshot = () =>
    db
      .prepare(`UPDATE page_snapshots SET last_status_code = ?, last_checked_at = ? WHERE scientist_id = ?`)
      .run(page.httpStatus ?? 0, now, sci.id);

  if (page.kind === "robots") {
    db.prepare(`UPDATE scientists SET last_crawled_at = ? WHERE id = ?`).run(now, sci.id);
    return {
      ...outcome,
      status: "skipped_robots",
      summary: "Not checked: the site's robots.txt does not allow it.",
    };
  }

  if (page.kind === "unreachable" || page.kind === "gone") {
    markVisited("unreachable");
    touchSnapshot();
    if (page.kind === "gone") outcome.vacanciesClosed = closeMissing(sci, [], "page removed", now);
    return {
      ...outcome,
      summary:
        page.kind === "gone"
          ? `The page no longer exists (HTTP ${page.httpStatus}).`
          : `Could not read the page (${page.httpStatus ? `HTTP ${page.httpStatus}` : "no answer"}).`,
    };
  }

  markVisited("active");

  if (page.kind === "not_modified") {
    touchSnapshot();
    db.prepare(
      `UPDATE vacancies SET last_seen_at = ?
       WHERE scientist_id = ? AND source = 'lab-crawler' AND status = 'open'`
    ).run(now, sci.id);
    return { ...outcome, status: "unchanged", summary: "No change since the last visit (HTTP 304)." };
  }

  const detected: ExtractedVacancy[] = [];
  const seenIds: string[] = [];
  for (const vac of page.vacancies) {
    // Keyed by person and level, so moving a page does not relist the opening.
    const id = `lab:${sha("sha1", `${sci.id}:${vac.degree_level}`, 16)}`;
    seenIds.push(id);
    const before = db.prepare(`SELECT status FROM vacancies WHERE id = ?`).get<{ status: string }>(id);
    db.prepare(
      `
      INSERT INTO vacancies (
        id, scientist_id, scientist_name, institution_id, institution_name,
        title, degree_level, field, subfield, country, country_code, city,
        description, funding_info, deadline, apply_url, source_url,
        contact_email, status, source, detected_at, updated_at, last_seen_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'lab-crawler', ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        updated_at = CASE
          WHEN vacancies.status != 'open' OR vacancies.description != excluded.description
            OR vacancies.deadline IS NOT excluded.deadline
          THEN excluded.updated_at ELSE vacancies.updated_at END,
        detected_at = CASE WHEN vacancies.status != 'open'
          THEN excluded.detected_at ELSE vacancies.detected_at END,
        scientist_name = excluded.scientist_name,
        institution_id = excluded.institution_id,
        institution_name = excluded.institution_name,
        title = excluded.title,
        field = excluded.field,
        subfield = excluded.subfield,
        description = excluded.description,
        funding_info = excluded.funding_info,
        deadline = excluded.deadline,
        apply_url = excluded.apply_url,
        source_url = excluded.source_url,
        contact_email = excluded.contact_email,
        status = 'open', closed_at = NULL, closed_reason = NULL,
        last_seen_at = excluded.last_seen_at
    `
    ).run(
      id, sci.id, sci.name, sci.institution_id, sci.institution_name,
      vac.title, vac.degree_level, sci.primary_field || "Physics", vac.subfield,
      sci.country, sci.country_code, sci.city, vac.description, vac.funding_info,
      vac.deadline, vac.source_url, vac.source_url,
      sci.email_kind === "shared" ? null : sci.email, now, now, now
    );
    if (before?.status !== "open") {
      detected.push(vac);
      logUpdate(
        sci.id,
        vac.source_url,
        "vacancy_detected",
        `New ${vac.degree_level} opening on ${sci.name}'s page: ${vac.title.slice(0, 140)}`,
        now
      );
    }
  }
  outcome.vacanciesDetected = detected.length;
  if (page.complete) {
    outcome.vacanciesClosed = closeMissing(sci, seenIds, "no longer on the page", now);
  }

  const hash = sha("sha256", comparableText(page.text), 24);
  // A page read without its recruitment page is not comparable with a full one.
  const comparable =
    page.complete && snap?.url === url && snap.last_text != null && snap.content_hash != null;
  const added = comparable ? findAddedLines(snap.last_text!, page.text) : [];
  const changed = comparable && snap.content_hash !== hash;

  if (page.complete || !snap) {
    db.prepare(
      `
      INSERT INTO page_snapshots (
        scientist_id, url, etag, last_modified, content_hash, last_title, last_text_excerpt,
        last_text, discovered_links, extractor_version, last_status_code, last_checked_at, last_changed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(scientist_id) DO UPDATE SET
        url = excluded.url, etag = excluded.etag, last_modified = excluded.last_modified,
        content_hash = excluded.content_hash, last_title = excluded.last_title,
        last_text_excerpt = excluded.last_text_excerpt, last_text = excluded.last_text,
        discovered_links = excluded.discovered_links, extractor_version = excluded.extractor_version,
        last_status_code = excluded.last_status_code, last_checked_at = excluded.last_checked_at,
        last_changed_at = COALESCE(excluded.last_changed_at, page_snapshots.last_changed_at)
    `
    ).run(
      sci.id, url, page.etag, page.lastModified, page.complete ? hash : null, page.title || null,
      page.excerpt || null, page.text, JSON.stringify(page.links), EXTRACTOR_VERSION,
      page.httpStatus, now, changed ? now : null
    );
  } else touchSnapshot();

  if (!comparable) {
    return { ...outcome, status: "baseline", summary: "First visit: saved a copy to compare with next time." };
  }
  if (!changed) {
    return { ...outcome, status: "unchanged", summary: "No change since the last visit." };
  }

  db.prepare(`UPDATE scientists SET last_webpage_update_at = ?, content_hash = ? WHERE id = ?`).run(
    now,
    hash,
    sci.id
  );
  const summary = added.length
    ? `New on the page: “${added[0].slice(0, 160)}”${added.length > 1 ? ` and ${added.length - 1} more line${added.length > 2 ? "s" : ""}` : ""}`
    : "Some text was removed from the page.";
  if (detected.length === 0) logUpdate(sci.id, url, "news_update", summary, now);
  return { ...outcome, status: "changed", summary };
}

/** Closes this person's crawled openings that the page no longer shows. */
function closeMissing(sci: Target, seenIds: string[], reason: string, now: string): number {
  const db = getDb();
  const open = db
    .prepare(
      `SELECT id, title, degree_level, source_url FROM vacancies
       WHERE scientist_id = ? AND source = 'lab-crawler' AND status = 'open'`
    )
    .all<{ id: string; title: string; degree_level: string; source_url: string }>(sci.id)
    .filter((v) => !seenIds.includes(v.id));
  for (const v of open) {
    db.prepare(
      `UPDATE vacancies SET status = 'closed', closed_at = ?, closed_reason = ?, updated_at = ? WHERE id = ?`
    ).run(now, reason, now, v.id);
    logUpdate(
      sci.id,
      v.source_url,
      "vacancy_closed",
      `${v.degree_level} opening closed (${reason}): ${v.title.slice(0, 120)}`,
      now
    );
  }
  return open.length;
}
