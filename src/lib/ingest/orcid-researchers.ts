import crypto from "node:crypto";
import { getDb } from "../db";
import { fetchJson } from "../net/json-api";
import { isPublicHttpUrl } from "../net/safe-fetch";
import { classifyResearcher } from "./classify";
import { canonicalInstitution, JAPANESE_UNIVERSITIES, WORLD_UNIVERSITIES } from "./universities";
import { COUNTRY_CENTROIDS, isDirectFacultyOrLabUrl } from "../physics-taxonomy";

/**
 * Group leaders from the public ORCID registry, in every country. People enter
 * their own job, employer and topics there, so nothing has to be guessed.
 * Only current faculty and group leaders are kept.
 */

const TOPICS: Array<[field: string, subfield: string, keywords: string[]]> = [
  ["Computer Science", "Artificial Intelligence & Machine Learning", ["machine learning", "natural language processing"]],
  ["Biology & Life Sciences", "Genomics & Bioinformatics", ["bioinformatics", "genomics"]],
  ["Chemistry", "Organic & Medicinal Chemistry", ["organic synthesis", "medicinal chemistry"]],
  ["Mathematics", "Pure Mathematics & Algebra", ["algebraic geometry", "number theory"]],
  ["Earth & Climate Science", "Climate Modeling & Atmospheric Science", ["climate modelling", "atmospheric science"]],
  ["Computer Science", "Systems & Distributed Computing", ["distributed systems", "cloud computing"]],
  ["Biology & Life Sciences", "Neuroscience & Neural Circuits", ["neuroscience", "computational neuroscience"]],
  ["Chemistry", "Catalysis & Materials Chemistry", ["catalysis", "materials chemistry"]],
  ["Mathematics", "Partial Differential Equations", ["partial differential equations", "functional analysis"]],
  ["Earth & Climate Science", "Geophysics & Seismology", ["geophysics", "seismology"]],
  ["Physics", "Condensed Matter & Materials", ["condensed matter physics", "superconductivity"]],
  ["Computer Science", "Cryptography & Security", ["cryptography", "computer security"]],
  ["Biology & Life Sciences", "Molecular & Cell Biology", ["cell biology", "molecular biology"]],
  ["Chemistry", "Computational & Quantum Chemistry", ["computational chemistry", "quantum chemistry"]],
  ["Mathematics", "Probability & Statistics", ["probability theory", "mathematical statistics"]],
  ["Earth & Climate Science", "Oceanography & Marine Science", ["oceanography", "marine biology"]],
  ["Physics", "Optics, Photonics & Lasers", ["photonics", "quantum optics"]],
  ["Computer Science", "Computer Vision & Robotics", ["computer vision", "robotics"]],
  ["Biology & Life Sciences", "Structural Biology & Cryo-EM", ["structural biology", "cryo-em"]],
  ["Chemistry", "Analytical & Physical Chemistry", ["analytical chemistry", "physical chemistry"]],
  ["Mathematics", "Geometry & Topology", ["differential geometry", "algebraic topology"]],
  ["Earth & Climate Science", "Geochemistry & Planetary Science", ["geochemistry", "planetary science"]],
  ["Physics", "Quantum Information & Computing", ["quantum information", "quantum computing"]],
  ["Computer Science", "Algorithms & Complexity Theory", ["algorithms", "computational complexity"]],
  ["Biology & Life Sciences", "Ecology & Evolutionary Biology", ["ecology", "evolutionary biology"]],
  ["Chemistry", "Electrochemistry & Clean Energy", ["electrochemistry", "batteries"]],
  ["Mathematics", "Applied & Computational Math", ["numerical analysis", "mathematical modelling"]],
  ["Physics", "Biophysics & Soft Matter", ["soft matter", "biophysics"]],
  ["Computer Science", "Human-Computer Interaction", ["human-computer interaction", "visualization"]],
  ["Biology & Life Sciences", "Synthetic Biology", ["synthetic biology", "metabolic engineering"]],
];

export interface Employment {
  role: string;
  department: string | null;
  institution: string;
  city: string | null;
  countryCode: string;
  ror: string | null;
}

export interface PersonDetails {
  websites: string[];
  email: string | null;
  keywords: string[];
}

interface EmploymentsResponse {
  "affiliation-group"?: Array<{
    summaries?: Array<{
      "employment-summary"?: {
        "role-title"?: string | null;
        "department-name"?: string | null;
        "start-date"?: { year?: { value?: string } | null } | null;
        "end-date"?: { year?: { value?: string } | null } | null;
        organization?: {
          name?: string;
          address?: { city?: string | null; country?: string | null } | null;
          "disambiguated-organization"?: {
            "disambiguated-organization-identifier"?: string;
            "disambiguation-source"?: string;
          } | null;
        } | null;
      };
    }>;
  }>;
}

interface PersonResponse {
  "researcher-urls"?: { "researcher-url"?: Array<{ url?: { value?: string } | null }> } | null;
  emails?: { email?: Array<{ email?: string | null }> } | null;
  keywords?: { keyword?: Array<{ content?: string | null }> } | null;
}

const SENIOR =
  /\bprof\b|profess?or|professeur|\bcatedr[aá]tic|\b(?:senior |university |associate )?lecturer\b|\bdozent|\bdocent|\breader\b|\bfaculty\b|ma[iî]tre de conf|\bprivatdozent|\b(?:group|team|lab(?:oratory)?|research|unit) (?:leader|head)\b|\bprincipal investigator\b|\binvestigador[ae]? principal|\bdirecteur de recherche|\bdirect(?:or|ora) de investigaci|\bhead of (?:the )?(?:\w+ )?(?:group|lab|department|unit)|教授|준교수|교수/i;
const NOT_SENIOR =
  /\bpost-?\s?doc|\bph\.?d\b.*\b(?:student|candidate)|\bstudent|\bdoctorand|\bemerit|\bretired|\bformer\b|\badjunct|\bassistant lecturer|\bvisiting|\bguest\b|\bhonorary|\bassistant to\b|\b(?:research|teaching) assistant\b|\bprof(?:essor|esor)a? (?:de )?(?:secundaria|ensino m[eé]dio)|\bschool teacher/i;

export const isSeniorRole = (role: string) => SENIOR.test(role) && !NOT_SENIOR.test(role);

/** The person's present senior post, or null if they have none. */
export function currentPost(data: EmploymentsResponse): Employment | null {
  const posts = (data["affiliation-group"] ?? [])
    .flatMap((g) => g.summaries ?? [])
    .map((s) => s["employment-summary"])
    .filter((e) => e && !e["end-date"]?.year?.value)
    .filter((e) => isSeniorRole(e!["role-title"] ?? ""))
    .sort((a, b) =>
      (b!["start-date"]?.year?.value ?? "0").localeCompare(a!["start-date"]?.year?.value ?? "0")
    );
  for (const post of posts) {
    const org = post!.organization;
    const code = org?.address?.country?.toUpperCase();
    if (!org?.name || !code || !/^[A-Z]{2}$/.test(code)) continue;
    const id = org["disambiguated-organization"];
    return {
      role: post!["role-title"]!.trim().replace(/\s+/g, " ").slice(0, 90),
      department: post!["department-name"]?.trim().slice(0, 120) || null,
      institution: canonicalInstitution(org.name).slice(0, 160),
      city: org.address?.city?.trim() || null,
      countryCode: code,
      ror:
        id?.["disambiguation-source"] === "ROR"
          ? (id["disambiguated-organization-identifier"] ?? null)
          : null,
    };
  }
  return null;
}

const NOT_A_LAB_PAGE =
  /(?:^|\.)(?:linkedin|twitter|x|facebook|instagram|youtube|researchgate|academia|scopus|webofscience|webofknowledge|publons|researcherid|google|orcid|semanticscholar|dblp|uni-trier|mendeley|medium|wikipedia|amazon|loop\.frontiersin|frontiersin|cnpq|ssrn|arxiv|inspirehep|mathscinet|ams|zbmath|genealogy|elibrary|clarivate|bsky|threads|t|bit|doi|openalex|kaggle|stackoverflow)\.(?:com|org|net|edu|br|ru|app|de|me|ly|co|nodak\.edu)(?:\.\w\w)?$/i;

export function personDetails(data: PersonResponse): PersonDetails {
  const websites = (data["researcher-urls"]?.["researcher-url"] ?? [])
    .map((u) => u.url?.value?.trim() ?? "")
    // Some entries are two addresses pasted together.
    .filter((u) => (u.match(/https?:/gi) ?? []).length === 1)
    .filter((u) => isPublicHttpUrl(u) && isDirectFacultyOrLabUrl(u))
    .filter((u) => {
      const host = new URL(u).hostname;
      return !NOT_A_LAB_PAGE.test(host) && !/^scholar\.|github\.com$|gitlab\.com$/i.test(host);
    });
  return {
    websites,
    email: data.emails?.email?.find((e) => e.email?.includes("@"))?.email?.trim() ?? null,
    keywords: (data.keywords?.keyword ?? [])
      .flatMap((k) => (k.content ?? "").split(/[,;]/))
      .map((k) => k.trim())
      .filter((k) => k.length > 2 && k.length < 70)
      .slice(0, 8),
  };
}

const englishCountry = new Intl.DisplayNames(["en"], { type: "region" });

interface Found {
  orcid: string;
  name: string;
  field: string;
  subfield: string | null;
}

function save(person: Found, post: Employment, details: PersonDetails, now: string) {
  const db = getDb();
  const country = englishCountry.of(post.countryCode) ?? post.countryCode;
  const centroid = COUNTRY_CENTROIDS[post.countryCode];
  const known =
    db
      .prepare(`SELECT id FROM institutions WHERE name = ? AND country_code = ? ORDER BY id LIMIT 1`)
      .get<{ id: string }>(post.institution, post.countryCode) ??
    (post.ror
      ? db.prepare(`SELECT id FROM institutions WHERE ror_id = ?`).get<{ id: string }>(post.ror)
      : undefined);
  const institutionId =
    known?.id ??
    (post.ror
      ? `ror:${post.ror.split("/").pop()}`
      : `inst:${crypto.createHash("sha1").update(`${post.institution}|${post.countryCode}`).digest("hex").slice(0, 12)}`);
  if (!known) {
    db.prepare(
      `INSERT OR IGNORE INTO institutions
         (id, ror_id, name, country, country_code, city, latitude, longitude, papers_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      institutionId, post.ror, post.institution, country, post.countryCode, post.city,
      centroid?.lat ?? null, centroid?.lng ?? null, now, now
    );
  }
  const place = [post.city, country].filter(Boolean).join(", ");
  const topics = details.keywords.length ? details.keywords.join(", ") : (person.subfield ?? person.field);
  const site = details.websites[0] ?? null;
  db.prepare(
    `INSERT INTO scientists
       (id, name, title, primary_field, subfields, institution_id, institution_name, country,
        country_code, city, orcid, email, homepage_url, lab_url, research_summary,
        webpage_status, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'orcid-registry', ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title, institution_id = excluded.institution_id,
       institution_name = excluded.institution_name, country = excluded.country,
       country_code = excluded.country_code, city = excluded.city, email = excluded.email,
       homepage_url = excluded.homepage_url, lab_url = excluded.lab_url,
       research_summary = excluded.research_summary, source = excluded.source,
       updated_at = excluded.updated_at`
  ).run(
    `orcid:${person.orcid}`, person.name, post.role, person.field, JSON.stringify(person.subfield ? [person.subfield] : []),
    institutionId, post.institution, country, post.countryCode, post.city, person.orcid,
    details.email, site, site,
    `${[post.department, post.institution].filter(Boolean).join(", ")} (${place}). Research: ${topics}.`,
    now, now
  );
}

async function inParallel<T>(items: T[], workers: number, run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) await run(item);
    })
  );
}

export interface OrcidOptions {
  field?: string;
  /** Most profiles to look at per run. ORCID allows 25,000 requests a day. */
  budget?: number;
  /** Search terms per run; the next run continues with the following ones. */
  topics?: number;
  universities?: string[];
  pageSize?: number;
  maxPeople?: number;
  now?: Date;
  lookup?: <T>(url: string) => Promise<T | null>;
}

interface Candidate {
  orcid: string;
  name: string;
  /** Known from the search term; otherwise worked out from the profile. */
  topic?: { field: string; subfield: string };
}

const API = "https://pub.orcid.org/v3.0";

export async function syncOrcidResearchers(options: OrcidOptions = {}) {
  const db = getDb();
  const lookup = options.lookup ?? (<T>(url: string) => fetchJson<T>(url, 15_000));
  const now = options.now ?? new Date();
  const stamp = now.toISOString();
  const pageSize = options.pageSize ?? 100;
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
  const result = { examined: 0, added: 0, rechecked: 0, removed: 0, universitiesDone: 0 };

  /** True if kept, false if not suitable, null if the service did not answer. */
  async function check(person: Candidate): Promise<boolean | null> {
    const jobs = await lookup<EmploymentsResponse>(`${API}/${person.orcid}/employments`);
    if (!jobs) return null;
    const post = currentPost(jobs);
    if (!post) return false;
    const data = await lookup<PersonResponse>(`${API}/${person.orcid}/person`);
    if (!data) return null;
    const details = personDetails(data);
    const topic = person.topic ?? classifyResearcher(post.department, details.keywords);
    if (!topic || (options.field && topic.field !== options.field)) return false;
    // A profile needs a way to reach the person, or at least their topics.
    if (!details.websites.length && !details.email && details.keywords.length < 2) return false;
    save({ orcid: person.orcid, name: person.name, ...topic }, post, details, stamp);
    return true;
  }

  const known = db.prepare(
    `SELECT 1 AS yes FROM scientists WHERE orcid = ?
     UNION SELECT 1 FROM orcid_checked WHERE orcid = ? AND checked_at > ? LIMIT 1`
  );
  const remember = db.prepare(`INSERT OR REPLACE INTO orcid_checked (orcid, checked_at) VALUES (?, ?)`);
  const progress = db.prepare(`SELECT position, finished_at FROM search_progress WHERE search = ?`);
  const saveProgress = db.prepare(
    `INSERT OR REPLACE INTO search_progress (search, position, finished_at) VALUES (?, ?, ?)`
  );
  const countPeople = db.prepare(`SELECT COUNT(*) AS n FROM scientists WHERE source = 'orcid-registry'`);
  const maxPeople = options.maxPeople ?? 8000;
  let budget = options.budget ?? 3000;

  /** Reads the next page of a search. False when there is nothing left or no answer. */
  async function readPage(search: string, topic?: Candidate["topic"]): Promise<boolean> {
    const at = progress.get<{ position: number; finished_at: string | null }>(search);
    const start = at?.position ?? 0;
    const page = await lookup<{
      "expanded-result"?: Array<{
        "orcid-id": string;
        "given-names"?: string | null;
        "family-names"?: string | null;
      }> | null;
    }>(`${API}/expanded-search/?q=${encodeURIComponent(search)}&start=${start}&rows=${pageSize}`);
    if (!page) return false;
    const rows = page["expanded-result"] ?? [];
    const people: Candidate[] = [];
    for (const r of rows) {
      const name = `${r["given-names"] ?? ""} ${r["family-names"] ?? ""}`.replace(/\s+/g, " ").trim();
      if (!name || !r["family-names"] || !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(r["orcid-id"])) continue;
      if (known.get(r["orcid-id"], r["orcid-id"], daysAgo(180))) continue;
      people.push({ orcid: r["orcid-id"], name, topic });
    }
    await inParallel(people, 6, async (person) => {
      result.examined++;
      budget--;
      const kept = await check(person);
      if (kept) result.added++;
      if (kept !== null) remember.run(person.orcid, stamp);
    });
    // ORCID does not serve results beyond the 10,000th.
    const finished = rows.length < pageSize || start + pageSize >= 10_000;
    saveProgress.run(search, finished ? 0 : start + pageSize, finished ? stamp : (at?.finished_at ?? null));
    return !finished;
  }

  const room = () => budget > 0 && countPeople.get<{ n: number }>()!.n < maxPeople;

  // 1. By subject, across all countries.
  const terms = [0, 1].flatMap((i) =>
    TOPICS.filter(([field]) => !options.field || field === options.field).map(
      ([field, subfield, keywords]) => ({ search: `keyword:"${keywords[i]}"`, topic: { field, subfield } })
    )
  );
  const topics = Math.min(options.topics ?? 8, terms.length);
  const first = Math.floor(now.getTime() / (6 * 3600_000)) * topics;
  for (let i = first; i < first + topics && room(); i++) {
    const { search, topic } = terms[i % terms.length];
    await readPage(search, topic);
  }

  // 2. Universities in turn, a page each, so that a large one does not hold up
  // the others. Those in Japan get three pages for every one elsewhere.
  const japanese = new Set(JAPANESE_UNIVERSITIES);
  const universities = (options.universities ?? [...JAPANESE_UNIVERSITIES, ...WORLD_UNIVERSITIES])
    .map((name) => {
      const search = `affiliation-org-name:"${name}" AND professor AND keyword:*`;
      const at = progress.get<{ position: number; finished_at: string | null }>(search);
      return { search, share: japanese.has(name) ? 3 : 1, position: at?.position ?? 0, finished: at?.finished_at ?? "" };
    })
    .filter((u) => u.finished < daysAgo(60));
  while (universities.length && room()) {
    const next = universities.reduce((a, b) => (b.position / b.share < a.position / a.share ? b : a));
    if (await readPage(next.search)) {
      next.position += pageSize;
      continue;
    }
    if (progress.get<{ finished_at: string | null }>(next.search)?.finished_at === stamp) result.universitiesDone++;
    universities.splice(universities.indexOf(next), 1);
  }

  // 3. People move and retire: look again at profiles not confirmed for two months.
  const old = db
    .prepare(
      `SELECT id, orcid, name, primary_field AS field, subfields FROM scientists
       WHERE source = 'orcid-registry' AND updated_at < ? ORDER BY updated_at LIMIT 400`
    )
    .all<{ id: string; orcid: string; name: string; field: string; subfields: string }>(daysAgo(60));
  await inParallel(old, 6, async (row) => {
    const subfield = (JSON.parse(row.subfields) as string[])[0] ?? row.field;
    const kept = await check({ ...row, topic: { field: row.field, subfield } });
    if (kept !== null) result.rechecked++;
    if (kept === false) {
      db.prepare(`DELETE FROM scientists WHERE id = ?`).run(row.id);
      result.removed++;
    }
  });
  return result;
}
