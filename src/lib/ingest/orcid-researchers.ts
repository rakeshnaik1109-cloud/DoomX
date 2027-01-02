import crypto from "node:crypto";
import { getDb } from "../db";
import { fetchJson } from "../net/json-api";
import { isPublicHttpUrl } from "../net/safe-fetch";
import { COUNTRY_CENTROIDS, isDirectFacultyOrLabUrl } from "../physics-taxonomy";

/**
 * Group leaders from the public ORCID registry, in every country. People enter
 * their own job, employer and website there, so nothing has to be guessed.
 * Only current faculty and group leaders who can be reached are kept.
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
      institution: org.name.trim().slice(0, 160),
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
  subfield: string;
}

function save(person: Found, post: Employment, details: PersonDetails, now: string) {
  const db = getDb();
  const country = englishCountry.of(post.countryCode) ?? post.countryCode;
  const centroid = COUNTRY_CENTROIDS[post.countryCode];
  const known = post.ror
    ? db.prepare(`SELECT id FROM institutions WHERE ror_id = ?`).get<{ id: string }>(post.ror)
    : db
        .prepare(`SELECT id FROM institutions WHERE name = ? AND country_code = ?`)
        .get<{ id: string }>(post.institution, post.countryCode);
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
  const topics = details.keywords.length ? details.keywords.join(", ") : person.subfield;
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
    `orcid:${person.orcid}`, person.name, post.role, person.field, JSON.stringify([person.subfield]),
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
  /** Search terms per run; the next run continues with the following ones. */
  searches?: number;
  rows?: number;
  maxPeople?: number;
  now?: Date;
  lookup?: <T>(url: string) => Promise<T | null>;
}

export async function syncOrcidResearchers(options: OrcidOptions = {}) {
  const db = getDb();
  const lookup = options.lookup ?? (<T>(url: string) => fetchJson<T>(url, 15_000));
  const now = options.now ?? new Date();
  const stamp = now.toISOString();
  const api = "https://pub.orcid.org/v3.0";
  const rows = options.rows ?? 80;
  const result = { examined: 0, added: 0, rechecked: 0, removed: 0 };

  /** True if kept, false if the person has no current senior post or no contact, null if unknown. */
  async function check(person: Found): Promise<boolean | null> {
    const jobs = await lookup<EmploymentsResponse>(`${api}/${person.orcid}/employments`);
    if (!jobs) return null;
    const post = currentPost(jobs);
    if (!post) return false;
    const data = await lookup<PersonResponse>(`${api}/${person.orcid}/person`);
    if (!data) return null;
    const details = personDetails(data);
    if (!details.websites.length && !details.email) return false;
    save(person, post, details, stamp);
    return true;
  }

  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM scientists WHERE source = 'orcid-registry'`)
    .get<{ n: number }>()!.n;
  if (total < (options.maxPeople ?? 6000)) {
    const terms = [0, 1].flatMap((i) =>
      TOPICS.filter(([field]) => !options.field || field === options.field).map(
        ([field, subfield, keywords]) => ({ field, subfield, keyword: keywords[i] })
      )
    );
    const searches = Math.min(options.searches ?? 16, terms.length);
    const first = Math.floor(now.getTime() / (6 * 3600_000)) * searches;
    const found = new Map<string, Found>();
    for (let i = first; i < first + searches; i++) {
      const { field, subfield, keyword } = terms[i % terms.length];
      const start = (Math.floor(i / terms.length) % 12) * rows;
      const q = encodeURIComponent(`keyword:"${keyword}"`);
      const page = await lookup<{
        "expanded-result"?: Array<{
          "orcid-id": string;
          "given-names"?: string | null;
          "family-names"?: string | null;
          "institution-name"?: string[] | null;
        }> | null;
      }>(`${api}/expanded-search/?q=${q}&start=${start}&rows=${rows}`);
      for (const r of page?.["expanded-result"] ?? []) {
        const name = `${r["given-names"] ?? ""} ${r["family-names"] ?? ""}`.replace(/\s+/g, " ").trim();
        const orcid = r["orcid-id"];
        if (!name || !r["family-names"] || !r["institution-name"]?.length) continue;
        if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) continue;
        if (!found.has(orcid)) found.set(orcid, { orcid, name, field, subfield });
      }
    }
    const known = db.prepare(`SELECT 1 AS yes FROM scientists WHERE orcid = ? LIMIT 1`);
    const fresh = [...found.values()].filter((p) => !known.get(p.orcid));
    await inParallel(fresh, 6, async (person) => {
      result.examined++;
      if (await check(person)) result.added++;
    });
  }

  // People move and retire: look again at profiles not confirmed for two months.
  const old = db
    .prepare(
      `SELECT id, orcid, name, primary_field AS field, subfields FROM scientists
       WHERE source = 'orcid-registry' AND updated_at < ? ORDER BY updated_at LIMIT 150`
    )
    .all<{ id: string; orcid: string; name: string; field: string; subfields: string }>(
      new Date(now.getTime() - 60 * 86_400_000).toISOString()
    );
  await inParallel(old, 6, async (row) => {
    const kept = await check({ ...row, subfield: JSON.parse(row.subfields)[0] ?? row.field });
    if (kept !== null) result.rechecked++;
    if (kept === false) {
      db.prepare(`DELETE FROM scientists WHERE id = ?`).run(row.id);
      result.removed++;
    }
  });
  return result;
}
