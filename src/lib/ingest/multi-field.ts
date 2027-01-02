import crypto from "node:crypto";
import { getDb } from "../db";
import {
  COUNTRY_CENTROIDS,
  mapInspireRanksToDegreeLevels,
  stripHtml,
} from "../physics-taxonomy";
import type { DegreeLevel } from "../types";
import { syncGlobalUniversityFaculty } from "./global-universities";
import { syncIndianStemFaculty } from "./india-stem";
import { syncPhysicsFromOpenSources, type SyncSummary } from "./physics";
import { syncUniversityProfessors } from "./professors";

interface RorOrganization {
  id: string;
  names?: Array<{ value: string; types?: string[] }>;
  links?: Array<{ type: string; value: string }>;
  locations?: Array<{
    geonames_details?: {
      name?: string;
      country_name?: string;
      country_code?: string;
      lat?: number;
      lng?: number;
    };
  }>;
}

interface EuropePmcResult {
  resultList?: {
    result?: Array<{
      title?: string;
      pubYear?: string;
      authorList?: {
        author?: Array<{
          fullName?: string;
          firstName?: string;
          lastName?: string;
          authorId?: { type?: string; value?: string };
          authorAffiliationDetailsList?: {
            authorAffiliation?: Array<{ affiliation?: string }>;
          };
        }>;
      };
    }>;
  };
}

interface OrcidExpandedResult {
  "expanded-result"?: Array<{
    "orcid-id": string;
    "given-names"?: string;
    "family-names"?: string;
    "institution-name"?: string[];
  }>;
}

interface FieldTopicSpec {
  field: string;
  subfield: string;
  orcidQueries: string[];
  epmcQuery?: string;
  inspireJobQuery?: string;
}

const MULTI_FIELD_SPECS: FieldTopicSpec[] = [
  {
    field: "Computer Science",
    subfield: "Artificial Intelligence & Machine Learning",
    orcidQueries: ["machine learning university", "deep learning computer science"],
    epmcQuery: "deep learning foundation model",
    inspireJobQuery: "machine learning OR artificial intelligence",
  },
  {
    field: "Computer Science",
    subfield: "Systems & Distributed Computing",
    orcidQueries: ["distributed systems computer science", "computer vision robotics"],
  },
  {
    field: "Biology & Life Sciences",
    subfield: "Genomics & Bioinformatics",
    orcidQueries: ["genomics bioinformatics"],
    epmcQuery: "CRISPR genome editing",
    inspireJobQuery: "biophysics OR bioinformatics",
  },
  {
    field: "Biology & Life Sciences",
    subfield: "Neuroscience & Neural Circuits",
    orcidQueries: ["neuroscience university"],
    epmcQuery: "neural circuits optogenetics",
  },
  {
    field: "Chemistry",
    subfield: "Catalysis & Materials Chemistry",
    orcidQueries: ["catalysis chemistry", "organic chemistry university"],
    epmcQuery: "electrocatalysis organic synthesis",
  },
  {
    field: "Chemistry",
    subfield: "Computational & Quantum Chemistry",
    orcidQueries: ["computational chemistry"],
  },
  {
    field: "Mathematics",
    subfield: "Pure Mathematics & Algebra",
    orcidQueries: ["pure mathematics university", "applied mathematics pde"],
    inspireJobQuery: "mathematics OR geometry OR algebra",
  },
  {
    field: "Earth & Climate Science",
    subfield: "Climate Modeling & Atmospheric Science",
    orcidQueries: ["climate science atmospheric", "geophysics oceanography"],
    epmcQuery: "climate modeling oceanography",
  },
];

async function fetchJson<T>(url: string, timeoutMs = 12000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "DoomX-Academia/0.2 (global-scientist-directory)",
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractInstitutionCandidate(affiliation: string): string {
  const parts = affiliation
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length > 3);
  const uni = parts.find((p) =>
    /\b(university|univ|institute|inst|college|school|eth|epfl|cnrs|max planck|mit|caltech|cern|academy|center|centre|lab)\b/i.test(
      p
    )
  );
  return (uni || parts[0] || affiliation).slice(0, 110);
}

export async function syncMultiFieldFromOpenSources(
  targetField = "ALL"
): Promise<SyncSummary & { fieldsSynced: string[] }> {
  const normalizedTarget = targetField.trim();
  let totalScientists = 0;
  let totalVacancies = 0;
  let totalInstitutions = 0;
  const fieldsSynced: string[] = [];

  if (normalizedTarget === "ALL" || normalizedTarget === "Physics") {
    const phys = await syncPhysicsFromOpenSources();
    totalScientists += phys.scientistsAdded;
    totalVacancies += phys.vacanciesAdded;
    totalInstitutions += phys.institutionsAdded;
    fieldsSynced.push("Physics");
    if (normalizedTarget === "Physics") {
      return {
        scientistsAdded: totalScientists,
        vacanciesAdded: totalVacancies,
        institutionsAdded: totalInstitutions,
        source: "inspire-hep+orcid",
        fieldsSynced,
      };
    }
  }

  const db = getDb();
  const now = new Date().toISOString();
  const runId = `sync_multi_${Date.now()}`;

  db.prepare(
    `INSERT INTO sync_runs (id, source, status, started_at) VALUES (?, ?, ?, ?)`
  ).run(runId, `multi-field:${normalizedTarget}`, "running", now);

  const upsertInstitution = db.prepare(`
    INSERT INTO institutions (
      id, inspire_id, ror_id, name, short_name, country, country_code,
      city, website_url, latitude, longitude, papers_count, created_at, updated_at
    ) VALUES (?, NULL, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      ror_id = COALESCE(excluded.ror_id, institutions.ror_id),
      country = excluded.country,
      country_code = excluded.country_code,
      city = COALESCE(excluded.city, institutions.city),
      website_url = COALESCE(excluded.website_url, institutions.website_url),
      latitude = COALESCE(excluded.latitude, institutions.latitude),
      longitude = COALESCE(excluded.longitude, institutions.longitude),
      updated_at = excluded.updated_at
  `);

  const upsertScientist = db.prepare(`
    INSERT INTO scientists (
      id, name, title, primary_field, subfields, arxiv_categories,
      institution_id, institution_name, country, country_code, city,
      orcid, inspire_id, openalex_id, email, homepage_url, lab_url,
      research_summary, publications_count, citations_count,
      last_crawled_at, last_webpage_update_at, webpage_status, content_hash,
      source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, 0, 0, ?, ?, 'pending', ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      primary_field = excluded.primary_field,
      subfields = excluded.subfields,
      institution_id = COALESCE(excluded.institution_id, scientists.institution_id),
      institution_name = COALESCE(excluded.institution_name, scientists.institution_name),
      country = excluded.country,
      country_code = excluded.country_code,
      city = COALESCE(excluded.city, scientists.city),
      orcid = COALESCE(excluded.orcid, scientists.orcid),
      homepage_url = COALESCE(excluded.homepage_url, scientists.homepage_url),
      lab_url = COALESCE(excluded.lab_url, scientists.lab_url),
      updated_at = excluded.updated_at
  `);

  const upsertVacancy = db.prepare(`
    INSERT INTO vacancies (
      id, scientist_id, scientist_name, institution_id, institution_name,
      title, degree_level, field, subfield, country, country_code, city,
      region, description, funding_info, deadline, apply_url, source_url,
      contact_email, status, source, detected_at, updated_at, last_seen_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?,
      strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      field = excluded.field,
      subfield = excluded.subfield,
      description = excluded.description,
      deadline = excluded.deadline,
      apply_url = excluded.apply_url,
      status = excluded.status,
      last_seen_at = excluded.last_seen_at,
      closed_at = NULL,
      closed_reason = NULL,
      updated_at = excluded.updated_at
  `);

  const findSameJob = db.prepare(
    `SELECT id FROM vacancies WHERE (id = ? OR id LIKE ?) AND id != ? LIMIT 1`
  );

  const rorCache = new Map<
    string,
    {
      id: string;
      name: string;
      country: string;
      country_code: string;
      city: string | null;
      website_url: string | null;
    } | null
  >();

  async function resolveViaRor(rawInstitutionName: string) {
    const cleanName = rawInstitutionName.trim();
    const key = cleanName.toLowerCase();
    if (rorCache.has(key)) return rorCache.get(key)!;

    const rorResp = await fetchJson<{ items?: RorOrganization[] }>(
      `https://api.ror.org/v2/organizations?query=${encodeURIComponent(cleanName)}`,
      8000
    );
    const top = rorResp?.items?.[0];
    const geo = top?.locations?.[0]?.geonames_details;
    const countryCode = geo?.country_code?.toUpperCase();
    const country = geo?.country_name;

    if (!top || !countryCode || !country) {
      rorCache.set(key, null);
      return null;
    }

    const displayName =
      top.names?.find((n) => n.types?.includes("ror_display"))?.value ||
      top.names?.[0]?.value ||
      cleanName;
    const website =
      top.links?.find((l) => l.type === "website")?.value || null;
    const rorSlug = top.id.split("/").pop() || crypto.randomBytes(6).toString("hex");
    const instId = `ror:${rorSlug}`;
    const centroid = COUNTRY_CENTROIDS[countryCode];

    upsertInstitution.run(
      instId,
      top.id,
      displayName,
      country,
      countryCode,
      geo?.name || null,
      website,
      geo?.lat ?? centroid?.lat ?? null,
      geo?.lng ?? centroid?.lng ?? null,
      now,
      now
    );
    totalInstitutions++;

    const resolved = {
      id: instId,
      name: displayName,
      country,
      country_code: countryCode,
      city: geo?.name || null,
      website_url: website,
    };
    rorCache.set(key, resolved);
    return resolved;
  }

  const specs =
    normalizedTarget === "ALL"
      ? MULTI_FIELD_SPECS
      : MULTI_FIELD_SPECS.filter((s) => s.field === normalizedTarget);

  try {
    for (const spec of specs) {
      if (!fieldsSynced.includes(spec.field)) {
        fieldsSynced.push(spec.field);
      }

      // 1. ORCID researchers resolved with ROR v2
      for (const oq of spec.orcidQueries) {
        const orcidData = await fetchJson<OrcidExpandedResult>(
          `https://pub.orcid.org/v3.0/expanded-search/?q=${encodeURIComponent(oq)}&rows=5`,
          9000
        );
        for (const row of orcidData?.["expanded-result"] || []) {
          const orcidId = row["orcid-id"];
          const fullName = `${row["given-names"] || ""} ${row["family-names"] || ""}`.trim();
          const instRaw = row["institution-name"]?.[0];
          if (!orcidId || !fullName || !instRaw) continue;

          const inst = await resolveViaRor(instRaw);
          if (!inst) continue;

          const sciId = `orcid:${orcidId}`;
          upsertScientist.run(
            sciId,
            fullName,
            "Research Scientist",
            spec.field,
            JSON.stringify([spec.subfield]),
            inst.id,
            inst.name,
            inst.country,
            inst.country_code,
            inst.city,
            orcidId,
            null,
            null,
            `ORCID-verified researcher in ${spec.subfield} at ${inst.name.replace(/\.+$/, "")}.`,
            null,
            null,
            crypto.createHash("sha1").update(sciId).digest("hex").slice(0, 16),
            "orcid+ror",
            now,
            now
          );
          totalScientists++;
        }
      }

      // 2. Europe PMC researchers (Biology, Chemistry, Earth/Climate, CS) resolved with ROR v2
      if (spec.epmcQuery) {
        const epmc = await fetchJson<EuropePmcResult>(
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(
            spec.epmcQuery
          )}&format=json&resultType=core&pageSize=4`,
          10000
        );

        for (const paper of epmc?.resultList?.result || []) {
          const authors = paper.authorList?.author || [];
          const pick = authors[authors.length - 1] || authors[0];
          if (!pick) continue;
          const name =
            pick.firstName && pick.lastName
              ? `${pick.firstName} ${pick.lastName}`.trim()
              : pick.fullName?.trim();
          const rawAff =
            pick.authorAffiliationDetailsList?.authorAffiliation?.[0]?.affiliation;
          if (!name || !rawAff) continue;

          const instCandidate = extractInstitutionCandidate(rawAff);
          const inst = await resolveViaRor(instCandidate);
          if (!inst) continue;

          const orcid =
            pick.authorId?.type === "ORCID" ? pick.authorId.value || null : null;
          const slug = crypto
            .createHash("sha1")
            .update(`${name}:${inst.id}:${spec.field}`)
            .digest("hex")
            .slice(0, 12);
          const sciId = orcid ? `orcid:${orcid}` : `epmc:${slug}`;

          upsertScientist.run(
            sciId,
            name,
            "Principal Investigator",
            spec.field,
            JSON.stringify([spec.subfield]),
            inst.id,
            inst.name,
            inst.country,
            inst.country_code,
            inst.city,
            orcid,
            null,
            null,
            `Published in ${spec.subfield}: "${(paper.title || "").slice(0, 130)}" at ${inst.name.replace(/\.+$/, "")}.`,
            null,
            null,
            crypto.createHash("sha1").update(sciId).digest("hex").slice(0, 16),
            "europepmc+ror",
            now,
            now
          );
          totalScientists++;
        }
      }

      // 3. Cross-disciplinary open vacancies from INSPIRE-HEP Jobs (CS, Math, Bio/Biophysics)
      if (spec.inspireJobQuery) {
        const jobData = await fetchJson<{
          hits?: {
            hits?: Array<{
              id: string;
              created?: string;
              updated?: string;
              metadata: {
                position?: string;
                description?: string;
                ranks?: string[];
                regions?: string[];
                deadline_date?: string;
                status?: string;
                urls?: Array<{ value: string }>;
                institutions?: Array<{ value?: string }>;
                contact_details?: Array<{ name?: string }>;
              };
            }>;
          };
        }>(
          `https://inspirehep.net/api/jobs?status=open&size=8&q=${encodeURIComponent(
            spec.inspireJobQuery
          )}`,
          10000
        );

        for (const hit of jobData?.hits?.hits || []) {
          const m = hit.metadata;
          const rawInst = m.institutions?.[0]?.value;
          if (!rawInst || !m.position) continue;
          // The same INSPIRE job can match several field queries: list it once.
          const ownId = `inspire-mf:${hit.id}:${spec.field.slice(0, 4).toLowerCase()}`;
          if (findSameJob.get(`inspire-job:${hit.id}`, `inspire-mf:${hit.id}:%`, ownId)) {
            continue;
          }
          const inst = await resolveViaRor(rawInst);
          if (!inst) continue;

          const cleanDesc = stripHtml(m.description || m.position);
          const levels = mapInspireRanksToDegreeLevels(
            m.ranks || [],
            m.position,
            cleanDesc
          );
          const primaryDegree: DegreeLevel = levels[0] || "PostDoc";
          const contactName = m.contact_details?.[0]?.name || null;
          let sciId: string | null = null;
          if (contactName) {
            const cSlug = crypto
              .createHash("sha1")
              .update(`${contactName}:${inst.id}:${spec.field}`)
              .digest("hex")
              .slice(0, 12);
            sciId = `contact:${cSlug}`;
            upsertScientist.run(
              sciId,
              contactName,
              "Faculty / Group Contact",
              spec.field,
              JSON.stringify([spec.subfield]),
              inst.id,
              inst.name,
              inst.country,
              inst.country_code,
              inst.city,
              null,
              m.urls?.[0]?.value || inst.website_url || `https://inspirehep.net/jobs/${hit.id}`,
              inst.website_url,
              `Supervising ${spec.subfield} openings at ${inst.name.replace(/\.+$/, "")}.`,
              null,
              null,
              crypto.createHash("sha1").update(inst.id).digest("hex").slice(0, 16),
              "inspire-hep+ror",
              now,
              now
            );
            totalScientists++;
          }

          const vacId = ownId;
          upsertVacancy.run(
            vacId,
            sciId,
            contactName,
            inst.id,
            inst.name,
            m.position,
            primaryDegree,
            spec.field,
            spec.subfield,
            inst.country,
            inst.country_code,
            inst.city,
            m.regions?.[0] || COUNTRY_CENTROIDS[inst.country_code]?.region || null,
            cleanDesc.slice(0, 1400),
            /\bfund(ed|ing)|fellowship|salary|stipend/i.test(cleanDesc)
              ? "Funded / Fellowship / Stipend details in announcement"
              : null,
            m.deadline_date || null,
            m.urls?.[0]?.value || `https://inspirehep.net/jobs/${hit.id}`,
            `https://inspirehep.net/jobs/${hit.id}`,
            m.status === "closed" ? "closed" : "open",
            "inspire-hep",
            hit.created || now,
            hit.updated || now
          );
          totalVacancies++;
        }
      }
    }

    const inStemResult = await syncIndianStemFaculty();
    totalScientists += inStemResult.professorsAdded;

    const globalUniResult = await syncGlobalUniversityFaculty();
    totalScientists += globalUniResult.professorsAdded;
    totalInstitutions += globalUniResult.institutesScraped;

    const profResult = await syncUniversityProfessors();
    totalScientists += profResult.professorsAdded;
    totalInstitutions += profResult.institutionsAdded;

    db.prepare(
      `UPDATE sync_runs SET status = ?, scientists_added = ?, vacancies_added = ?, institutions_added = ?, finished_at = ? WHERE id = ?`
    ).run(
      "completed",
      totalScientists,
      totalVacancies,
      totalInstitutions,
      new Date().toISOString(),
      runId
    );

    return {
      scientistsAdded: totalScientists,
      vacanciesAdded: totalVacancies,
      institutionsAdded: totalInstitutions,
      source: "inspire-hep+orcid+europepmc+ror+wikidata",
      fieldsSynced,
    };
  } catch (err) {
    db.prepare(
      `UPDATE sync_runs SET status = ?, notes = ?, finished_at = ? WHERE id = ?`
    ).run(
      "failed",
      err instanceof Error ? err.message : "Multi-field sync failed",
      new Date().toISOString(),
      runId
    );
    throw err;
  }
}
