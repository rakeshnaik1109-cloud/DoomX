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
  email_kind: "direct" | "shared";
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

function likePattern(text: string): string {
  return `%${text.trim().replace(/[\\%_]/g, "\\$&")}%`;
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
    email_kind: row.email_kind,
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
  const profCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM scientists WHERE title LIKE '%Professor%' OR title LIKE '%Principal Investigator%' OR title LIKE '%Faculty%' OR title LIKE '%Reader%'`
    )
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
    professors_count: profCount,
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
  field?: string;
  role?: string;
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
    const pattern = likePattern(params.q);
    whereClauses.push(
      `(s.name LIKE ? ESCAPE '\\' OR s.title LIKE ? ESCAPE '\\' OR s.institution_name LIKE ? ESCAPE '\\' OR s.subfields LIKE ? ESCAPE '\\' OR s.research_summary LIKE ? ESCAPE '\\' OR s.country LIKE ? ESCAPE '\\' OR s.primary_field LIKE ? ESCAPE '\\')`
    );
    args.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  if (params.field && params.field !== "ALL") {
    whereClauses.push(`s.primary_field = ?`);
    args.push(params.field);
  }

  if (params.role === "professor") {
    whereClauses.push(
      `(s.title LIKE '%Professor%' OR s.title LIKE '%Principal Investigator%' OR s.title LIKE '%Faculty%' OR s.title LIKE '%Reader%')`
    );
  }

  if (params.country && params.country !== "ALL") {
    whereClauses.push(`s.country_code = ?`);
    args.push(params.country.toUpperCase());
  }

  if (params.subfield && params.subfield !== "ALL") {
    whereClauses.push(`s.subfields LIKE ? ESCAPE '\\'`);
    args.push(likePattern(JSON.stringify(params.subfield)));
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

  let orderSql = `open_vacancies_count DESC, CASE WHEN s.lab_url IS NOT NULL THEN 1 ELSE 0 END DESC, s.last_webpage_update_at DESC, s.name ASC`;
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

  const fieldFacets = db
    .prepare(
      `
      SELECT primary_field AS value, primary_field AS label, COUNT(*) AS count
      FROM scientists
      GROUP BY primary_field
      ORDER BY count DESC, primary_field ASC
    `
    )
    .all<FacetItem>()
    .map((r) => ({ ...r }));

  const countryFacets = db
    .prepare(
      `
      SELECT country_code AS value, country AS label, COUNT(*) AS count
      FROM scientists
      WHERE country_code != 'UN'
      ${params.field && params.field !== "ALL" ? "AND primary_field = ?" : ""}
      GROUP BY country_code, country
      ORDER BY count DESC, country ASC
    `
    )
    .all<{ value: string; label: string; count: number }>(
      ...(params.field && params.field !== "ALL" ? [params.field] : [])
    )
    .map((r) => ({ ...r }));

  const allSubfieldsRows = db
    .prepare(
      `SELECT subfields FROM scientists ${
        params.field && params.field !== "ALL" ? "WHERE primary_field = ?" : ""
      }`
    )
    .all<{ subfields: string }>(
      ...(params.field && params.field !== "ALL" ? [params.field] : [])
    );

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
      fields: fieldFacets,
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
  field?: string;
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
    const pattern = likePattern(params.q);
    whereClauses.push(
      `(v.title LIKE ? ESCAPE '\\' OR v.description LIKE ? ESCAPE '\\' OR v.institution_name LIKE ? ESCAPE '\\' OR v.scientist_name LIKE ? ESCAPE '\\' OR v.subfield LIKE ? ESCAPE '\\' OR v.country LIKE ? ESCAPE '\\' OR v.field LIKE ? ESCAPE '\\')`
    );
    args.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  if (params.field && params.field !== "ALL") {
    whereClauses.push(`v.field = ?`);
    args.push(params.field);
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

  const fieldFacets = db
    .prepare(
      `SELECT field AS value, field AS label, COUNT(*) AS count FROM vacancies WHERE status = 'open' GROUP BY field ORDER BY count DESC`
    )
    .all<FacetItem>()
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
      `SELECT subfield AS value, subfield AS label, COUNT(*) AS count FROM vacancies WHERE status = 'open' ${
        params.field && params.field !== "ALL" ? "AND field = ?" : ""
      } GROUP BY subfield ORDER BY count DESC`
    )
    .all<FacetItem>(...(params.field && params.field !== "ALL" ? [params.field] : []))
    .map((r) => ({ ...r }));

  return {
    vacancies,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    facets: {
      fields: fieldFacets,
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

export function getCountryBreakdown(field?: string): CountrySummary[] {
  const db = getDb();
  const hasField = Boolean(field && field !== "ALL");
  const vacFilter = hasField ? "AND v.field = ?" : "";
  const sciFilter = hasField ? "AND s.primary_field = ?" : "";
  const args: string[] = [];
  if (hasField) {
    args.push(field!, field!, field!, field!, field!);
  }

  return db
    .prepare(
      `
      SELECT
        s.country_code,
        MIN(s.country) AS country,
        COUNT(DISTINCT s.id) AS scientists_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' ${vacFilter}) AS open_vacancies_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' AND v.degree_level = 'PhD' ${vacFilter}) AS phd_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' AND v.degree_level = 'PostDoc' ${vacFilter}) AS postdoc_count,
        (SELECT COUNT(*) FROM vacancies v WHERE v.country_code = s.country_code AND v.status = 'open' AND v.degree_level = 'Master' ${vacFilter}) AS master_count
      FROM scientists s
      WHERE s.country_code != 'UN' ${sciFilter}
      GROUP BY s.country_code
      ORDER BY scientists_count DESC, open_vacancies_count DESC
    `
    )
    .all<CountrySummary>(...args)
    .map((r) => ({ ...r }));
}

export interface CommunitySubmissionInput {
  scientistName: string;
  title?: string;
  field?: string;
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
  const primaryField = input.field?.trim() || "Physics";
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
    ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'community', ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      primary_field = excluded.primary_field,
      homepage_url = excluded.homepage_url,
      lab_url = excluded.lab_url,
      subfields = excluded.subfields,
      research_summary = COALESCE(excluded.research_summary, scientists.research_summary),
      updated_at = excluded.updated_at
  `
  ).run(
    scientistId,
    input.scientistName,
    input.title || "Principal Investigator",
    primaryField,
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
    input.researchSummary ||
      `${primaryField} research group at ${input.institutionName} (${input.subfield}).`,
    null, // not crawled yet, so the crawler takes it first
    null,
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
    `upd_comm_${crypto.randomBytes(8).toString("hex")}`,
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
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'community', ?, ?)
    `
    ).run(
      vacancyId,
      scientistId,
      input.scientistName,
      instId,
      input.institutionName,
      input.vacancyTitle.trim(),
      input.vacancyDegree || "PhD",
      primaryField,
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
      `upd_comm_vac_${crypto.randomBytes(8).toString("hex")}`,
      scientistId,
      input.vacancyApplyUrl || input.homepageUrl,
      "vacancy_detected",
      `New ${input.vacancyDegree || "PhD"} vacancy submitted: ${input.vacancyTitle.trim()}`,
      now
    );
  }

  return { scientistId, vacancyId };
}

export interface ClaimProfileInput {
  title?: string;
  labUrl?: string;
  email?: string;
  orcid?: string;
  researchSummary?: string;
}

/** Applies an approved edit. Public requests go through the review queue. */
export function claimScientistProfile(
  scientistId: string,
  input: ClaimProfileInput,
  options: { log?: boolean } = {}
) {
  const db = getDb();
  const existing = db
    .prepare(`SELECT id, homepage_url, lab_url FROM scientists WHERE id = ?`)
    .get<{ id: string; homepage_url: string | null; lab_url: string | null }>(scientistId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextLabUrl = input.labUrl?.trim() || existing.lab_url || existing.homepage_url;

  db.prepare(
    `
    UPDATE scientists SET
      title = COALESCE(?, title),
      lab_url = COALESCE(?, lab_url),
      homepage_url = COALESCE(?, homepage_url),
      email = COALESCE(?, email),
      orcid = COALESCE(?, orcid),
      research_summary = COALESCE(?, research_summary)
    WHERE id = ?
  `
  ).run(
    input.title?.trim() || null,
    nextLabUrl || null,
    nextLabUrl || null,
    input.email?.trim() || null,
    input.orcid?.trim() || null,
    input.researchSummary?.trim() || null,
    scientistId
  );

  if (options.log === false) return getScientistById(scientistId);

  db.prepare(
    `
    INSERT INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, 'profile_verified', ?, ?)
  `
  ).run(
    `upd_claim_${crypto.randomBytes(8).toString("hex")}`,
    scientistId,
    nextLabUrl || "",
    `Profile details updated after review.`,
    now
  );

  return getScientistById(scientistId);
}

export interface SavedAlertRecord {
  id: string;
  label: string;
  field: string;
  subfield: string;
  country_code: string;
  degree_level: string;
  created_at: string;
  matching_count: number;
  matches: Vacancy[];
}

export function getWatchlistData(sessionKey: string) {
  const db = getDb();

  const sciBookmarks = db
    .prepare(
      `
      SELECT
        s.*,
        (SELECT COUNT(*) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_vacancies_count,
        (SELECT GROUP_CONCAT(v.degree_level) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_degrees
      FROM bookmarks b
      JOIN scientists s ON s.id = b.item_id
      WHERE b.session_key = ? AND b.item_type = 'scientist'
      ORDER BY b.created_at DESC
    `
    )
    .all<RawScientistRow>(sessionKey)
    .map(parseScientistRow);

  const vacBookmarks = db
    .prepare(
      `
      SELECT v.*
      FROM bookmarks b
      JOIN vacancies v ON v.id = b.item_id
      WHERE b.session_key = ? AND b.item_type = 'vacancy'
      ORDER BY b.created_at DESC
    `
    )
    .all<Vacancy>(sessionKey)
    .map((r) => ({ ...r }));

  const rawAlerts = db
    .prepare(
      `SELECT * FROM saved_alerts WHERE session_key = ? ORDER BY created_at DESC`
    )
    .all<{
      id: string;
      label: string;
      field: string;
      subfield: string;
      country_code: string;
      degree_level: string;
      created_at: string;
    }>(sessionKey)
    .map((r) => ({ ...r }));

  const alerts: SavedAlertRecord[] = rawAlerts.map((a) => {
    const res = searchVacancies({
      field: a.field,
      subfield: a.subfield,
      country: a.country_code,
      degree: a.degree_level,
      status: "open",
      limit: 6,
    });
    return {
      ...a,
      matching_count: res.total,
      matches: res.vacancies,
    };
  });

  const bookmarkedIds = db
    .prepare(`SELECT item_type, item_id FROM bookmarks WHERE session_key = ?`)
    .all<{ item_type: string; item_id: string }>(sessionKey)
    .map((r) => `${r.item_type}:${r.item_id}`);

  return {
    scientists: sciBookmarks,
    vacancies: vacBookmarks,
    alerts,
    bookmarkedIds,
  };
}

export function toggleBookmark(
  sessionKey: string,
  itemType: "scientist" | "vacancy",
  itemId: string
): { saved: boolean } {
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT id FROM bookmarks WHERE session_key = ? AND item_type = ? AND item_id = ?`
    )
    .get<{ id: string }>(sessionKey, itemType, itemId);

  if (existing) {
    db.prepare(`DELETE FROM bookmarks WHERE id = ?`).run(existing.id);
    return { saved: false };
  }

  db.prepare(
    `INSERT INTO bookmarks (id, session_key, item_type, item_id, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(
    `bm_${crypto.randomBytes(6).toString("hex")}`,
    sessionKey,
    itemType,
    itemId,
    new Date().toISOString()
  );
  return { saved: true };
}

export function createSavedAlert(
  sessionKey: string,
  input: {
    label?: string;
    field?: string;
    subfield?: string;
    countryCode?: string;
    degreeLevel?: string;
  }
) {
  const db = getDb();
  const field = input.field?.trim() || "ALL";
  const subfield = input.subfield?.trim() || "ALL";
  const countryCode = input.countryCode?.trim().toUpperCase() || "ALL";
  const degreeLevel = input.degreeLevel?.trim() || "ALL";
  const autoLabel =
    input.label?.trim() ||
    [
      degreeLevel === "ALL" ? "All Positions" : degreeLevel,
      subfield !== "ALL" ? subfield : field === "ALL" ? "All Fields" : field,
      countryCode === "ALL" ? "Global" : countryCode,
    ].join(" · ");

  const id = `alert_${crypto.randomBytes(6).toString("hex")}`;
  db.prepare(
    `
    INSERT INTO saved_alerts (
      id, session_key, label, field, subfield, country_code, degree_level, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    sessionKey,
    autoLabel,
    field,
    subfield,
    countryCode,
    degreeLevel,
    new Date().toISOString()
  );
  return id;
}

export function deleteSavedAlert(sessionKey: string, alertId: string) {
  const db = getDb();
  db.prepare(`DELETE FROM saved_alerts WHERE id = ? AND session_key = ?`).run(
    alertId,
    sessionKey
  );
}

