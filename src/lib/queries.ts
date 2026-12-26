import crypto from "node:crypto";
import { getDb } from "./db";
import type {
  DegreeLevel,
  DirectoryStats,
  FacetItem,
  Scientist,
  Vacancy,
  WebpageUpdate,
} from "./types";

interface RawScientistRow {
  id: string;
  name: string;
  title: string;
  primary_field: string;
  subfields: string;
  arxiv_categories: string;
  institution_id: string | null;
  institution_name: string | null;
  country: string;
  country_code: string;
  city: string | null;
  orcid: string | null;
  inspire_id: string | null;
  openalex_id: string | null;
  email: string | null;
  homepage_url: string | null;
  lab_url: string | null;
  research_summary: string | null;
  publications_count: number;
  citations_count: number;
  last_crawled_at: string | null;
  last_webpage_update_at: string | null;
  webpage_status: "active" | "pending" | "unreachable";
  source: string;
  open_vacancies_count?: number;
  open_degrees?: string | null;
}

function parseScientistRow(row: RawScientistRow): Scientist {
  let subfields: string[] = [];
  let arxivCategories: string[] = [];
  try {
    subfields = JSON.parse(row.subfields || "[]");
  } catch {
    subfields = [];
  }
  try {
    arxivCategories = JSON.parse(row.arxiv_categories || "[]");
  } catch {
    arxivCategories = [];
  }
  const openDegrees = row.open_degrees
    ? (Array.from(new Set(row.open_degrees.split(",").filter(Boolean))) as DegreeLevel[])
    : [];

  return {
    id: row.id,
    name: row.name,
    title: row.title,
    primary_field: row.primary_field,
    subfields,
    arxiv_categories: arxivCategories,
    institution_id: row.institution_id,
    institution_name: row.institution_name,
    country: row.country,
    country_code: row.country_code,
    city: row.city,
    orcid: row.orcid,
    inspire_id: row.inspire_id,
    openalex_id: row.openalex_id,
    email: row.email,
    homepage_url: row.homepage_url,
    lab_url: row.lab_url,
    research_summary: row.research_summary,
    publications_count: row.publications_count,
    citations_count: row.citations_count,
    last_crawled_at: row.last_crawled_at,
    last_webpage_update_at: row.last_webpage_update_at,
    webpage_status: row.webpage_status,
    source: row.source,
    open_vacancies_count: row.open_vacancies_count ?? 0,
    open_degree_levels: openDegrees,
  };
}

export function getDirectoryStats(): DirectoryStats {
  const db = getDb();
  const sCount = db
    .prepare(`SELECT COUNT(*) AS c FROM scientists`)
    .get<{ c: number }>()?.c ?? 0;
  const iCount = db
    .prepare(`SELECT COUNT(*) AS c FROM institutions`)
    .get<{ c: number }>()?.c ?? 0;
  const vOpen = db
    .prepare(`SELECT COUNT(*) AS c FROM vacancies WHERE status = 'open'`)
    .get<{ c: number }>()?.c ?? 0;
  const countries = db
    .prepare(
      `SELECT COUNT(DISTINCT country_code) AS c FROM scientists WHERE country_code != 'UN'`
    )
    .get<{ c: number }>()?.c ?? 0;
  const phdCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM vacancies WHERE status = 'open' AND degree_level = 'PhD'`
    )
    .get<{ c: number }>()?.c ?? 0;
  const postdocCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM vacancies WHERE status = 'open' AND degree_level = 'PostDoc'`
    )
    .get<{ c: number }>()?.c ?? 0;
  const masterCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM vacancies WHERE status = 'open' AND degree_level = 'Master'`
    )
    .get<{ c: number }>()?.c ?? 0;
  const updatesCount = db
    .prepare(`SELECT COUNT(*) AS c FROM webpage_updates`)
    .get<{ c: number }>()?.c ?? 0;
  const lastSync = db
    .prepare(
      `SELECT finished_at FROM sync_runs WHERE status = 'completed' ORDER BY finished_at DESC LIMIT 1`
    )
    .get<{ finished_at: string | null }>()?.finished_at ?? null;

  return {
    total_scientists: sCount,
    total_institutions: iCount,
    total_open_vacancies: vOpen,
    total_countries: countries,
    phd_vacancies: phdCount,
    postdoc_vacancies: postdocCount,
    master_vacancies: masterCount,
    recent_updates_count: updatesCount,
    last_sync_at: lastSync,
  };
}

export interface ScientistFilterParams {
  q?: string;
  country?: string;
  subfield?: string;
  degree?: string;
  hasVacancy?: boolean;
  sort?: "vacancies" | "updated" | "name";
  page?: number;
  limit?: number;
}

export function searchScientists(params: ScientistFilterParams = {}) {
  const db = getDb();
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(48, Math.max(1, params.limit ?? 24));
  const offset = (page - 1) * limit;

  const whereClauses: string[] = ["1=1"];
  const args: (string | number)[] = [];

  if (params.q && params.q.trim()) {
    const pattern = `%${params.q.trim()}%`;
    whereClauses.push(
      `(s.name LIKE ? OR s.institution_name LIKE ? OR s.subfields LIKE ? OR s.research_summary LIKE ? OR s.country LIKE ?)`
    );
    args.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (params.country && params.country !== "ALL") {
    whereClauses.push(`s.country_code = ?`);
    args.push(params.country.toUpperCase());
  }

  if (params.subfield && params.subfield !== "ALL") {
    whereClauses.push(`s.subfields LIKE ?`);
    args.push(`%${params.subfield}%`);
  }

  if (params.degree && params.degree !== "ALL") {
    whereClauses.push(
      `EXISTS (SELECT 1 FROM vacancies v2 WHERE v2.scientist_id = s.id AND v2.status = 'open' AND v2.degree_level = ?)`
    );
    args.push(params.degree);
  } else if (params.hasVacancy) {
    whereClauses.push(
      `EXISTS (SELECT 1 FROM vacancies v2 WHERE v2.scientist_id = s.id AND v2.status = 'open')`
    );
  }

  const whereSql = whereClauses.join(" AND ");

  let orderSql = `open_vacancies_count DESC, s.last_webpage_update_at DESC, s.name ASC`;
  if (params.sort === "updated") {
    orderSql = `s.last_webpage_update_at DESC, open_vacancies_count DESC`;
  } else if (params.sort === "name") {
    orderSql = `s.name ASC`;
  }

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS count FROM scientists s WHERE ${whereSql}`)
    .get<{ count: number }>(...args);
  const total = totalRow?.count ?? 0;

  const rows = db
    .prepare(
      `
      SELECT
        s.*,
        (SELECT COUNT(*) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_vacancies_count,
        (SELECT GROUP_CONCAT(v.degree_level) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_degrees
      FROM scientists s
      WHERE ${whereSql}
      ORDER BY ${orderSql}
      LIMIT ? OFFSET ?
    `
    )
    .all<RawScientistRow>(...args, limit, offset);

  const countryFacets = db
    .prepare(
      `
      SELECT country_code AS value, country AS label, COUNT(*) AS count
      FROM scientists
      WHERE country_code != 'UN'
      GROUP BY country_code, country
      ORDER BY count DESC, country ASC
    `
    )
    .all<{ value: string; label: string; count: number }>()
    .map((r) => ({ ...r }));

  const allSubfieldsRows = db
    .prepare(`SELECT subfields FROM scientists`)
    .all<{ subfields: string }>();
  const subfieldCounts = new Map<string, number>();
  for (const r of allSubfieldsRows) {
    try {
      const list = JSON.parse(r.subfields || "[]") as string[];
      for (const sf of list) {
        subfieldCounts.set(sf, (subfieldCounts.get(sf) || 0) + 1);
      }
    } catch {
      // ignore malformed
    }
  }
  const subfieldFacets: FacetItem[] = Array.from(subfieldCounts.entries())
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => b.count - a.count);

  return {
    scientists: rows.map(parseScientistRow),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    facets: {
      countries: countryFacets,
      subfields: subfieldFacets,
    },
  };
}

export function getScientistById(id: string) {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        s.*,
        (SELECT COUNT(*) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_vacancies_count,
        (SELECT GROUP_CONCAT(v.degree_level) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_degrees
      FROM scientists s
      WHERE s.id = ?
    `
    )
    .get<RawScientistRow>(id);

  if (!row) return null;

  const vacancies = db
    .prepare(
      `SELECT * FROM vacancies WHERE scientist_id = ? ORDER BY status ASC, updated_at DESC`
    )
    .all<Vacancy>(id)
    .map((r) => ({ ...r }));

  const updates = db
    .prepare(
      `SELECT * FROM webpage_updates WHERE scientist_id = ? ORDER BY detected_at DESC LIMIT 20`
    )
    .all<WebpageUpdate>(id)
    .map((r) => ({ ...r }));

  const rawInst = row.institution_id
    ? db
        .prepare(`SELECT * FROM institutions WHERE id = ?`)
        .get<Record<string, unknown>>(row.institution_id) ?? null
    : null;
  const institution = rawInst ? { ...rawInst } : null;

  const rawSnap = db
    .prepare(`SELECT * FROM page_snapshots WHERE scientist_id = ?`)
    .get<Record<string, unknown>>(id);
  let snapshot: {
    url: string;
    etag: string | null;
    last_modified: string | null;
    content_hash: string | null;
    last_title: string | null;
    last_text_excerpt: string | null;
    discovered_links: string[];
    last_status_code: number | null;
    last_checked_at: string | null;
    last_changed_at: string | null;
  } | null = null;

  if (rawSnap) {
    let links: string[] = [];
    try {
      links = JSON.parse(String(rawSnap.discovered_links || "[]"));
    } catch {
      links = [];
    }
    snapshot = {
      url: String(rawSnap.url || ""),
      etag: (rawSnap.etag as string | null) ?? null,
      last_modified: (rawSnap.last_modified as string | null) ?? null,
      content_hash: (rawSnap.content_hash as string | null) ?? null,
      last_title: (rawSnap.last_title as string | null) ?? null,
      last_text_excerpt: (rawSnap.last_text_excerpt as string | null) ?? null,
      discovered_links: links,
      last_status_code: (rawSnap.last_status_code as number | null) ?? null,
      last_checked_at: (rawSnap.last_checked_at as string | null) ?? null,
      last_changed_at: (rawSnap.last_changed_at as string | null) ?? null,
    };
  }

  return {
    scientist: parseScientistRow(row),
    institution,
    vacancies,
    updates,
    snapshot,
  };
}

export function getLastMonitorRun() {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM sync_runs WHERE source = 'webpage-monitor' ORDER BY started_at DESC LIMIT 1`
    )
    .get<Record<string, unknown>>();
  return row ? { ...row } : null;
}

export interface VacancyFilterParams {
  q?: string;
  degree?: string;
  country?: string;
  subfield?: string;
  status?: "open" | "closed" | "all";
  sort?: "recent" | "deadline";
  page?: number;
  limit?: number;
}

export function searchVacancies(params: VacancyFilterParams = {}) {
  const db = getDb();
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 24));
  const offset = (page - 1) * limit;

  const whereClauses: string[] = ["1=1"];
  const args: (string | number)[] = [];

  if (params.status && params.status !== "all") {
    whereClauses.push(`v.status = ?`);
    args.push(params.status);
  } else if (!params.status) {
    whereClauses.push(`v.status = 'open'`);
  }

  if (params.q && params.q.trim()) {
    const pattern = `%${params.q.trim()}%`;
    whereClauses.push(
      `(v.title LIKE ? OR v.description LIKE ? OR v.institution_name LIKE ? OR v.scientist_name LIKE ? OR v.subfield LIKE ? OR v.country LIKE ?)`
    );
    args.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  if (params.degree && params.degree !== "ALL") {
    whereClauses.push(`v.degree_level = ?`);
    args.push(params.degree);
  }

  if (params.country && params.country !== "ALL") {
    whereClauses.push(`v.country_code = ?`);
    args.push(params.country.toUpperCase());
  }

  if (params.subfield && params.subfield !== "ALL") {
    whereClauses.push(`v.subfield = ?`);
    args.push(params.subfield);
  }

  const whereSql = whereClauses.join(" AND ");
  const orderSql =
    params.sort === "deadline"
      ? `CASE WHEN v.deadline IS NULL THEN 1 ELSE 0 END, v.deadline ASC, v.updated_at DESC`
      : `v.updated_at DESC, v.detected_at DESC`;

  const total =
    db
      .prepare(`SELECT COUNT(*) AS count FROM vacancies v WHERE ${whereSql}`)
      .get<{ count: number }>(...args)?.count ?? 0;

  const vacancies = db
    .prepare(
      `SELECT v.* FROM vacancies v WHERE ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`
    )
    .all<Vacancy>(...args, limit, offset)
    .map((r) => ({ ...r }));

  const degreeFacets = db
    .prepare(
      `SELECT degree_level AS value, degree_level AS label, COUNT(*) AS count FROM vacancies WHERE status = 'open' GROUP BY degree_level ORDER BY count DESC`
    )
    .all<FacetItem>()
    .map((r) => ({ ...r }));

  const countryFacets = db
    .prepare(
      `SELECT country_code AS value, country AS label, COUNT(*) AS count FROM vacancies WHERE status = 'open' AND country_code != 'UN' GROUP BY country_code, country ORDER BY count DESC, country ASC`
    )
    .all<FacetItem>()
    .map((r) => ({ ...r }));

  const subfieldFacets = db
    .prepare(
      `SELECT subfield AS value, subfield AS label, COUNT(*) AS count FROM vacancies WHERE status = 'open' GROUP BY subfield ORDER BY count DESC`
    )
    .all<FacetItem>()
    .map((r) => ({ ...r }));

  return {
    vacancies,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    facets: {
      degrees: degreeFacets,
      countries: countryFacets,
      subfields: subfieldFacets,
    },
  };
}

export function getRecentWebpageUpdates(limit = 20): WebpageUpdate[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        u.*,
        s.name AS scientist_name,
        s.institution_name AS institution_name,
        s.country_code AS country_code
      FROM webpage_updates u
      JOIN scientists s ON s.id = u.scientist_id
      ORDER BY u.detected_at DESC
      LIMIT ?
    `
    )
    .all<WebpageUpdate>(limit)
    .map((r) => ({ ...r }));
}

export interface CountrySummary {
  country_code: string;
  country: string;
  scientists_count: number;
  open_vacancies_count: number;
  phd_count: number;
  postdoc_count: number;
  master_count: number;
}

export function getCountryBreakdown(): CountrySummary[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        s.country_code,
        s.country,
        COUNT(DISTINCT s.id) AS scientists_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open') AS open_vacancies_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' AND v.degree_level = 'PhD') AS phd_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' AND v.degree_level = 'PostDoc') AS postdoc_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' AND v.degree_level = 'Master') AS master_count
      FROM scientists s
      WHERE s.country_code != 'UN'
      GROUP BY s.country_code, s.country
      ORDER BY scientists_count DESC, open_vacancies_count DESC
    `
    )
    .all<CountrySummary>()
    .map((r) => ({ ...r }));
}

export interface CommunitySubmissionInput {
  scientistName: string;
  title?: string;
  institutionName: string;
  country: string;
  countryCode: string;
  city?: string;
  subfield: string;
  homepageUrl: string;
  email?: string;
  orcid?: string;
  researchSummary?: string;
  vacancyTitle?: string;
  vacancyDegree?: DegreeLevel;
  vacancyDeadline?: string;
  vacancyDescription?: string;
  vacancyApplyUrl?: string;
}

export function createCommunitySubmission(input: CommunitySubmissionInput) {
  const db = getDb();
  const now = new Date().toISOString();
  const slug = crypto
    .createHash("sha1")
    .update(`${input.scientistName}:${input.institutionName}:${input.homepageUrl}`)
    .digest("hex")
    .slice(0, 12);
  const instSlug = crypto
    .createHash("sha1")
    .update(`${input.institutionName}:${input.countryCode}`)
    .digest("hex")
    .slice(0, 10);

  const instId = `community-inst:${instSlug}`;
  const scientistId = `community:${slug}`;

  db.prepare(
    `
    INSERT INTO institutions (
      id, name, country, country_code, city, website_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at
  `
  ).run(
    instId,
    input.institutionName,
    input.country,
    input.countryCode.toUpperCase(),
    input.city || null,
    input.homepageUrl,
    now,
    now
  );

  db.prepare(
    `
    INSERT INTO scientists (
      id, name, title, primary_field, subfields, arxiv_categories,
      institution_id, institution_name, country, country_code, city,
      orcid, email, homepage_url, lab_url, research_summary,
      last_crawled_at, last_webpage_update_at, webpage_status, content_hash,
      source, created_at, updated_at
    ) VALUES (?, ?, ?, 'Physics', ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 'community', ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      homepage_url = excluded.homepage_url,
      subfields = excluded.subfields,
      research_summary = COALESCE(excluded.research_summary, scientists.research_summary),
      last_webpage_update_at = excluded.last_webpage_update_at,
      updated_at = excluded.updated_at
  `
  ).run(
    scientistId,
    input.scientistName,
    input.title || "Principal Investigator",
    JSON.stringify([input.subfield]),
    instId,
    input.institutionName,
    input.country,
    input.countryCode.toUpperCase(),
    input.city || null,
    input.orcid || null,
    input.email || null,
    input.homepageUrl,
    input.homepageUrl,
    input.researchSummary || `Physics lab at ${input.institutionName} (${input.subfield}).`,
    now,
    now,
    crypto.createHash("sha1").update(input.homepageUrl).digest("hex").slice(0, 16),
    now,
    now
  );

  db.prepare(
    `
    INSERT INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `
  ).run(
    `upd_comm_${Date.now()}`,
    scientistId,
    input.homepageUrl,
    "profile_verified",
    `Lab webpage registered for continuous monitoring: ${input.institutionName}`,
    now
  );

  let vacancyId: string | null = null;
  if (input.vacancyTitle && input.vacancyTitle.trim()) {
    vacancyId = `community-vac:${slug}:${Date.now()}`;
    db.prepare(
      `
      INSERT INTO vacancies (
        id, scientist_id, scientist_name, institution_id, institution_name,
        title, degree_level, field, subfield, country, country_code, city,
        description, deadline, apply_url, source_url, contact_email,
        status, source, detected_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Physics', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'community', ?, ?)
    `
    ).run(
      vacancyId,
      scientistId,
      input.scientistName,
      instId,
      input.institutionName,
      input.vacancyTitle.trim(),
      input.vacancyDegree || "PhD",
      input.subfield,
      input.country,
      input.countryCode.toUpperCase(),
      input.city || null,
      input.vacancyDescription?.trim() ||
        `Open ${input.vacancyDegree || "PhD"} opportunity with ${input.scientistName} at ${input.institutionName}.`,
      input.vacancyDeadline || null,
      input.vacancyApplyUrl || input.homepageUrl,
      input.homepageUrl,
      input.email || null,
      now,
      now
    );

    db.prepare(
      `
      INSERT INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    ).run(
      `upd_comm_vac_${Date.now()}`,
      scientistId,
      input.vacancyApplyUrl || input.homepageUrl,
      "vacancy_detected",
      `New ${input.vacancyDegree || "PhD"} vacancy submitted: ${input.vacancyTitle.trim()}`,
      now
    );
  }

  return { scientistId, vacancyId };
}
