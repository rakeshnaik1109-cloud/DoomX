import crypto from "node:crypto";
import { getDb } from "../db";
import {
  COUNTRY_CENTROIDS,
  mapArxivCategoriesToSubfields,
  mapInspireRanksToDegreeLevels,
  stripHtml,
} from "../physics-taxonomy";
import type { DegreeLevel } from "../types";

interface InspireHit<T> {
  id: string;
  created?: string;
  updated?: string;
  metadata: T;
}

interface InspireInstitutionMeta {
  ICN?: string[];
  legacy_ICN?: string;
  urls?: Array<{ value: string }>;
  addresses?: Array<{
    country?: string;
    country_code?: string;
    cities?: string[];
    latitude?: number;
    longitude?: number;
  }>;
  number_of_papers?: number;
  control_number?: number;
}

interface InspireAuthorMeta {
  name?: { value?: string; preferred_name?: string };
  ids?: Array<{ schema?: string; value?: string }>;
  urls?: Array<{ value: string; description?: string }>;
  email_addresses?: Array<{ value: string; current?: boolean }>;
  arxiv_categories?: string[];
  positions?: Array<{
    current?: boolean;
    institution?: string;
    rank?: string;
    record?: { $ref?: string };
  }>;
  control_number?: number;
}

interface InspireJobMeta {
  position?: string;
  description?: string;
  ranks?: string[];
  regions?: string[];
  arxiv_categories?: string[];
  deadline_date?: string;
  status?: string;
  urls?: Array<{ value: string }>;
  institutions?: Array<{
    value?: string;
    record?: { $ref?: string };
  }>;
  contact_details?: Array<{
    name?: string;
    email?: string;
    record?: { $ref?: string };
  }>;
  control_number?: number;
}

const REGION_TO_FALLBACK_COUNTRY: Record<string, { country: string; code: string }> = {
  Europe: { country: "Switzerland", code: "CH" },
  "North America": { country: "United States", code: "US" },
  Asia: { country: "China", code: "CN" },
  "Middle East": { country: "Israel", code: "IL" },
  "South America": { country: "Brazil", code: "BR" },
  Australasia: { country: "Australia", code: "AU" },
  Africa: { country: "South Africa", code: "ZA" },
};

async function fetchJson<T>(url: string, timeoutMs = 12000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "DoomX-Academia/0.1 (global-scientist-directory)",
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

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return results;
}

function cleanAuthorName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes(",")) {
    const parts = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts.slice(1).join(" ")} ${parts[0]}`.replace(/\s+/g, " ").trim();
    }
  }
  return trimmed;
}

function extractInspireIdFromRef(ref?: string): string | null {
  if (!ref) return null;
  const match = ref.match(/\/(\d+)(?:\?.*)?$/);
  return match ? match[1] : null;
}

function inferCountryFromName(name: string, regions: string[] = []): { country: string; code: string } {
  const lower = name.toLowerCase();
  if (lower.includes("cern") || lower.includes("eth") || lower.includes("epfl") || lower.includes("geneva") || lower.includes("zurich")) {
    return { country: "Switzerland", code: "CH" };
  }
  if (lower.includes("mit") || lower.includes("stanford") || lower.includes("harvard") || lower.includes("caltech") || lower.includes("fermilab") || lower.includes("princeton") || lower.includes("berkeley") || lower.includes("chicago") || lower.includes("brookhaven") || lower.includes("slac")) {
    return { country: "United States", code: "US" };
  }
  if (lower.includes("oxford") || lower.includes("cambridge") || lower.includes("imperial") || lower.includes("edinburgh") || lower.includes("manchester") || lower.includes("durham")) {
    return { country: "United Kingdom", code: "GB" };
  }
  if (lower.includes("max planck") || lower.includes("desy") || lower.includes("munich") || lower.includes("heidelberg") || lower.includes("hannover") || lower.includes("bonn") || lower.includes("karlsruhe")) {
    return { country: "Germany", code: "DE" };
  }
  if (lower.includes("tokyo") || lower.includes("kek") || lower.includes("kyoto") || lower.includes("osaka") || lower.includes("riken")) {
    return { country: "Japan", code: "JP" };
  }
  if (lower.includes("tifr") || lower.includes("iisc") || lower.includes("iit") || lower.includes("harish") || lower.includes("icts") || lower.includes("bengaluru") || lower.includes("mumbai")) {
    return { country: "India", code: "IN" };
  }
  if (lower.includes("beijing") || lower.includes("tsinghua") || lower.includes("peking") || lower.includes("nanjing") || lower.includes("ustc") || lower.includes("chinese academy")) {
    return { country: "China", code: "CN" };
  }
  if (lower.includes("cnrs") || lower.includes("saclay") || lower.includes("paris") || lower.includes("sorbonne") || lower.includes("lyon")) {
    return { country: "France", code: "FR" };
  }
  if (lower.includes("perimeter") || lower.includes("toronto") || lower.includes("mcgill") || lower.includes("waterloo") || lower.includes("triumf")) {
    return { country: "Canada", code: "CA" };
  }
  if (lower.includes("nikhef") || lower.includes("delft") || lower.includes("leiden") || lower.includes("amsterdam")) {
    return { country: "Netherlands", code: "NL" };
  }
  if (lower.includes("infn") || lower.includes("sapienza") || lower.includes("bologna") || lower.includes("padua") || lower.includes("ictp") || lower.includes("trieste")) {
    return { country: "Italy", code: "IT" };
  }
  if (lower.includes("melbourne") || lower.includes("sydney") || lower.includes("anu")) {
    return { country: "Australia", code: "AU" };
  }
  for (const r of regions) {
    if (REGION_TO_FALLBACK_COUNTRY[r]) return REGION_TO_FALLBACK_COUNTRY[r];
  }
  return { country: "International", code: "UN" };
}

export interface SyncSummary {
  scientistsAdded: number;
  vacanciesAdded: number;
  institutionsAdded: number;
  source: string;
}

export async function syncPhysicsFromOpenSources(): Promise<SyncSummary> {
  const db = getDb();
  const now = new Date().toISOString();
  const runId = `sync_${Date.now()}`;

  db.prepare(
    `INSERT INTO sync_runs (id, source, status, started_at) VALUES (?, ?, ?, ?)`
  ).run(runId, "inspire-hep+orcid", "running", now);

  let scientistsAdded = 0;
  let vacanciesAdded = 0;
  let institutionsAdded = 0;

  const upsertInstitution = db.prepare(`
    INSERT INTO institutions (
      id, inspire_id, ror_id, name, short_name, country, country_code,
      city, website_url, latitude, longitude, papers_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      country = excluded.country,
      country_code = excluded.country_code,
      city = COALESCE(excluded.city, institutions.city),
      website_url = COALESCE(excluded.website_url, institutions.website_url),
      papers_count = MAX(institutions.papers_count, excluded.papers_count),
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
    ) VALUES (?, ?, ?, 'Physics', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      subfields = excluded.subfields,
      arxiv_categories = excluded.arxiv_categories,
      institution_id = COALESCE(excluded.institution_id, scientists.institution_id),
      institution_name = COALESCE(excluded.institution_name, scientists.institution_name),
      country = excluded.country,
      country_code = excluded.country_code,
      city = COALESCE(excluded.city, scientists.city),
      orcid = COALESCE(excluded.orcid, scientists.orcid),
      email = COALESCE(excluded.email, scientists.email),
      homepage_url = COALESCE(excluded.homepage_url, scientists.homepage_url),
      lab_url = COALESCE(excluded.lab_url, scientists.lab_url),
      last_crawled_at = COALESCE(excluded.last_crawled_at, scientists.last_crawled_at),
      last_webpage_update_at = COALESCE(excluded.last_webpage_update_at, scientists.last_webpage_update_at),
      updated_at = excluded.updated_at
  `);

  const upsertVacancy = db.prepare(`
    INSERT INTO vacancies (
      id, scientist_id, scientist_name, institution_id, institution_name,
      title, degree_level, field, subfield, country, country_code, city,
      region, description, funding_info, deadline, apply_url, source_url,
      contact_email, status, source, detected_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Physics', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      scientist_id = COALESCE(excluded.scientist_id, vacancies.scientist_id),
      scientist_name = COALESCE(excluded.scientist_name, vacancies.scientist_name),
      title = excluded.title,
      description = excluded.description,
      deadline = excluded.deadline,
      apply_url = excluded.apply_url,
      status = excluded.status,
      updated_at = excluded.updated_at
  `);

  const insertUpdate = db.prepare(`
    INSERT OR IGNORE INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  // Cache for fetched INSPIRE institutions & authors during this sync run
  const instCache = new Map<
    string,
    {
      id: string;
      name: string;
      country: string;
      country_code: string;
      city: string | null;
      website_url: string | null;
    }
  >();

  async function resolveInspireInstitution(
    inspireInstId: string | null,
    fallbackName: string,
    regions: string[] = []
  ) {
    if (inspireInstId && instCache.has(inspireInstId)) {
      return instCache.get(inspireInstId)!;
    }

    if (inspireInstId) {
      const data = await fetchJson<InspireHit<InspireInstitutionMeta>>(
        `https://inspirehep.net/api/institutions/${inspireInstId}`
      );
      if (data?.metadata) {
        const meta = data.metadata;
        const addr = meta.addresses?.[0];
        const validIcn = meta.ICN?.find((n) => n && !/^obsolete$/i.test(n.trim()));
        const validLegacy =
          meta.legacy_ICN && !/^obsolete$/i.test(meta.legacy_ICN.trim())
            ? meta.legacy_ICN
            : null;
        const name = validIcn || fallbackName || validLegacy || "Physics Institute";
        const fallback = inferCountryFromName(name, regions);
        const country = addr?.country || fallback.country;
        const code = (addr?.country_code || fallback.code).toUpperCase();
        const city = addr?.cities?.[0] || null;
        const website = meta.urls?.[0]?.value || null;
        const centroid = COUNTRY_CENTROIDS[code];
        const instId = `inspire:${inspireInstId}`;

        upsertInstitution.run(
          instId,
          inspireInstId,
          null,
          name,
          meta.legacy_ICN || null,
          country,
          code,
          city,
          website,
          addr?.latitude ?? centroid?.lat ?? null,
          addr?.longitude ?? centroid?.lng ?? null,
          meta.number_of_papers ?? 0,
          now,
          now
        );
        institutionsAdded++;

        const resolved = {
          id: instId,
          name,
          country,
          country_code: code,
          city,
          website_url: website,
        };
        instCache.set(inspireInstId, resolved);
        return resolved;
      }
    }

    const fallback = inferCountryFromName(fallbackName, regions);
    const slug = crypto.createHash("sha1").update(fallbackName).digest("hex").slice(0, 12);
    const instId = `inst:${slug}`;
    const centroid = COUNTRY_CENTROIDS[fallback.code];
    upsertInstitution.run(
      instId,
      inspireInstId,
      null,
      fallbackName,
      null,
      fallback.country,
      fallback.code,
      null,
      null,
      centroid?.lat ?? null,
      centroid?.lng ?? null,
      0,
      now,
      now
    );
    institutionsAdded++;
    return {
      id: instId,
      name: fallbackName,
      country: fallback.country,
      country_code: fallback.code,
      city: null,
      website_url: null,
    };
  }

  try {
    // 1. Fetch open Physics jobs across general + PHD + MASTER + POSTDOC from INSPIRE-HEP
    const jobFeedUrls = [
      "https://inspirehep.net/api/jobs?status=open&size=45&sort=mostrecent",
      "https://inspirehep.net/api/jobs?status=open&ranks=PHD&size=30&sort=mostrecent",
      "https://inspirehep.net/api/jobs?status=open&ranks=MASTER&size=20&sort=mostrecent",
      "https://inspirehep.net/api/jobs?status=open&ranks=POSTDOC&size=30&sort=mostrecent",
    ];

    const jobResponses = await Promise.all(
      jobFeedUrls.map((u) =>
        fetchJson<{ hits?: { hits?: InspireHit<InspireJobMeta>[] } }>(u, 15000)
      )
    );

    const jobMap = new Map<string, InspireHit<InspireJobMeta>>();
    for (const resp of jobResponses) {
      for (const hit of resp?.hits?.hits || []) {
        if (!jobMap.has(hit.id)) {
          jobMap.set(hit.id, hit);
        }
      }
    }

    const jobs = Array.from(jobMap.values());

    // Pre-resolve unique institutions referenced by jobs
    const uniqueInstRefs = new Map<string, { id: string; name: string; regions: string[] }>();
    for (const job of jobs) {
      const inst = job.metadata.institutions?.[0];
      const instId = extractInspireIdFromRef(inst?.record?.$ref);
      if (instId && !uniqueInstRefs.has(instId)) {
        uniqueInstRefs.set(instId, {
          id: instId,
          name: inst?.value || "Physics Research Institute",
          regions: job.metadata.regions || [],
        });
      }
    }

    await mapWithConcurrency(Array.from(uniqueInstRefs.values()), 6, async (item) => {
      await resolveInspireInstitution(item.id, item.name, item.regions);
    });

    // Resolve contact scientists referenced by jobs
    const contactRefs = new Map<
      string,
      { authorId: string; fallbackInstId: string | null; regions: string[] }
    >();
    for (const job of jobs) {
      for (const c of job.metadata.contact_details || []) {
        const authorId = extractInspireIdFromRef(c.record?.$ref);
        if (authorId && !contactRefs.has(authorId)) {
          const instId = extractInspireIdFromRef(
            job.metadata.institutions?.[0]?.record?.$ref
          );
          contactRefs.set(authorId, {
            authorId,
            fallbackInstId: instId,
            regions: job.metadata.regions || [],
          });
        }
      }
    }

    const authorMetaMap = new Map<string, InspireHit<InspireAuthorMeta>>();
    await mapWithConcurrency(Array.from(contactRefs.values()).slice(0, 45), 6, async (c) => {
      const author = await fetchJson<InspireHit<InspireAuthorMeta>>(
        `https://inspirehep.net/api/authors/${c.authorId}`
      );
      if (author) authorMetaMap.set(c.authorId, author);
    });

    // Insert vacancies and linked scientists
    for (const job of jobs) {
      const m = job.metadata;
      const instMeta = m.institutions?.[0];
      const inspireInstId = extractInspireIdFromRef(instMeta?.record?.$ref);
      const instResolved = await resolveInspireInstitution(
        inspireInstId,
        instMeta?.value || "International Physics Institute",
        m.regions || []
      );

      const subfields = mapArxivCategoriesToSubfields(m.arxiv_categories || []);
      const primarySubfield = subfields[0] || "High Energy & Particle Physics";
      const cleanDesc = stripHtml(m.description || m.position || "");
      const degreeLevels = mapInspireRanksToDegreeLevels(
        m.ranks || [],
        m.position || "",
        cleanDesc
      );
      const primaryDegree: DegreeLevel = degreeLevels.includes("PhD")
        ? "PhD"
        : degreeLevels.includes("Master")
        ? "Master"
        : degreeLevels[0];

      // Determine supervising / contact scientist
      const contact = m.contact_details?.[0];
      const contactAuthorId = extractInspireIdFromRef(contact?.record?.$ref);
      let scientistId: string | null = null;
      let scientistName: string | null = contact?.name
        ? cleanAuthorName(contact.name)
        : null;

      if (contactAuthorId && authorMetaMap.has(contactAuthorId)) {
        const aHit = authorMetaMap.get(contactAuthorId)!;
        const am = aHit.metadata;
        const name = cleanAuthorName(
          am.name?.preferred_name || am.name?.value || scientistName || "Physics Researcher"
        );
        const orcid = am.ids?.find((i) => i.schema === "ORCID")?.value || null;
        const email =
          am.email_addresses?.find((e) => e.current)?.value ||
          am.email_addresses?.[0]?.value ||
          contact?.email ||
          null;
        const homepageUrl = am.urls?.[0]?.value || null;
        const authorSubfields = mapArxivCategoriesToSubfields(
          am.arxiv_categories || m.arxiv_categories || []
        );

        scientistId = `inspire:${contactAuthorId}`;
        scientistName = name;

        upsertScientist.run(
          scientistId,
          name,
          "Principal Investigator",
          JSON.stringify(authorSubfields),
          JSON.stringify(am.arxiv_categories || m.arxiv_categories || []),
          instResolved.id,
          instResolved.name,
          instResolved.country,
          instResolved.country_code,
          instResolved.city,
          orcid,
          contactAuthorId,
          null,
          email,
          homepageUrl,
          homepageUrl,
          `Research group active in ${authorSubfields.join(", ")} at ${instResolved.name.replace(/\.+$/, "")}.`,
          0,
          0,
          now,
          job.updated || now,
          "active",
          crypto.createHash("sha1").update(homepageUrl || scientistId).digest("hex").slice(0, 16),
          "inspire-hep",
          aHit.created || now,
          now
        );
        scientistsAdded++;

        insertUpdate.run(
          `upd_job_${job.id}`,
          scientistId,
          m.urls?.[0]?.value || `https://inspirehep.net/jobs/${job.id}`,
          "vacancy_detected",
          `Detected ${degreeLevels.join("/")} opening: ${m.position || "Research Position"}`,
          job.updated || now
        );
      } else if (scientistName) {
        const slug = crypto
          .createHash("sha1")
          .update(`${scientistName}:${instResolved.id}`)
          .digest("hex")
          .slice(0, 12);
        scientistId = `contact:${slug}`;
        const announcementUrl = m.urls?.[0]?.value || null;

        upsertScientist.run(
          scientistId,
          scientistName,
          "Faculty / Group Contact",
          JSON.stringify(subfields),
          JSON.stringify(m.arxiv_categories || []),
          instResolved.id,
          instResolved.name,
          instResolved.country,
          instResolved.country_code,
          instResolved.city,
          null,
          null,
          null,
          contact?.email || null,
          announcementUrl,
          announcementUrl,
          `Supervising contact for ${primarySubfield} openings at ${instResolved.name}.`,
          0,
          0,
          now,
          job.updated || now,
          "active",
          crypto.createHash("sha1").update(announcementUrl || scientistId).digest("hex").slice(0, 16),
          "inspire-hep",
          now,
          now
        );
        scientistsAdded++;

        insertUpdate.run(
          `upd_job_${job.id}`,
          scientistId,
          announcementUrl || `https://inspirehep.net/jobs/${job.id}`,
          "vacancy_detected",
          `Open ${degreeLevels.join("/")} position listed: ${m.position || "Research Position"}`,
          job.updated || now
        );
      }

      const applyUrl = m.urls?.[0]?.value || `https://inspirehep.net/jobs/${job.id}`;
      const sourceUrl = `https://inspirehep.net/jobs/${job.id}`;
      const fundingInfo = /\bfund(ed|ing)|scholarship|fellowship|salary|stipend/i.test(
        cleanDesc
      )
        ? "Funded / Fellowship / Stipend details in announcement"
        : null;

      // Insert primary degree level (and additional levels if job explicitly spans e.g. PhD & Master)
      const levelsToStore = degreeLevels.slice(0, 2);
      for (const lvl of levelsToStore) {
        const vacId =
          lvl === primaryDegree
            ? `inspire-job:${job.id}`
            : `inspire-job:${job.id}:${lvl.toLowerCase()}`;
        upsertVacancy.run(
          vacId,
          scientistId,
          scientistName,
          instResolved.id,
          instResolved.name,
          m.position || `${lvl} Position in ${primarySubfield}`,
          lvl,
          primarySubfield,
          instResolved.country,
          instResolved.country_code,
          instResolved.city,
          m.regions?.[0] || COUNTRY_CENTROIDS[instResolved.country_code]?.region || null,
          cleanDesc.slice(0, 1400) || `Open ${lvl} position at ${instResolved.name}.`,
          fundingInfo,
          m.deadline_date || null,
          applyUrl,
          sourceUrl,
          contact?.email || null,
          m.status === "closed" ? "closed" : "open",
          "inspire-hep",
          job.created || now,
          job.updated || now
        );
        vacanciesAdded++;
      }
    }

    // 2. Fetch diverse global physicists across subfields & regions from INSPIRE-HEP Authors
    const authorQueries = [
      "positions.current:true and arxiv_categories:quant-ph",
      "positions.current:true and arxiv_categories:cond-mat",
      "positions.current:true and arxiv_categories:astro-ph",
      "positions.current:true and arxiv_categories:gr-qc",
      "positions.current:true and arxiv_categories:hep-th",
      "positions.current:true and arxiv_categories:nucl-th",
    ];

    const authorLists = await mapWithConcurrency(authorQueries, 3, async (q) =>
      fetchJson<{ hits?: { hits?: InspireHit<InspireAuthorMeta>[] } }>(
        `https://inspirehep.net/api/authors?size=12&sort=mostrecent&q=${encodeURIComponent(q)}`,
        12000
      )
    );

    const extraInstRefs = new Map<string, string>();
    const extraAuthors: InspireHit<InspireAuthorMeta>[] = [];
    for (const list of authorLists) {
      for (const hit of list?.hits?.hits || []) {
        extraAuthors.push(hit);
        const currentPos =
          hit.metadata.positions?.find((p) => p.current) || hit.metadata.positions?.[0];
        const instId = extractInspireIdFromRef(currentPos?.record?.$ref);
        if (instId && !instCache.has(instId)) {
          extraInstRefs.set(instId, currentPos?.institution || "Physics Department");
        }
      }
    }

    await mapWithConcurrency(Array.from(extraInstRefs.entries()).slice(0, 35), 6, async ([id, name]) => {
      await resolveInspireInstitution(id, name);
    });

    for (const hit of extraAuthors) {
      const m = hit.metadata;
      const rawName = m.name?.preferred_name || m.name?.value;
      if (!rawName) continue;
      const name = cleanAuthorName(rawName);
      const currentPos = m.positions?.find((p) => p.current) || m.positions?.[0];
      const instId = extractInspireIdFromRef(currentPos?.record?.$ref);
      const instResolved = await resolveInspireInstitution(
        instId,
        currentPos?.institution || "Physics Research Center"
      );
      const subfields = mapArxivCategoriesToSubfields(m.arxiv_categories || []);
      const orcid = m.ids?.find((i) => i.schema === "ORCID")?.value || null;
      const email =
        m.email_addresses?.find((e) => e.current)?.value ||
        m.email_addresses?.[0]?.value ||
        null;
      const homepageUrl = m.urls?.[0]?.value || null;
      const scientistId = `inspire:${hit.id}`;

      upsertScientist.run(
        scientistId,
        name,
        currentPos?.rank ? cleanAuthorName(currentPos.rank) : "Research Physicist",
        JSON.stringify(subfields),
        JSON.stringify(m.arxiv_categories || []),
        instResolved.id,
        instResolved.name,
        instResolved.country,
        instResolved.country_code,
        instResolved.city,
        orcid,
        hit.id,
        null,
        email,
        homepageUrl,
        homepageUrl,
        `Active researcher in ${subfields.join(", ")} affiliated with ${instResolved.name}.`,
        0,
        0,
        now,
        hit.updated || now,
        "active",
        crypto.createHash("sha1").update(homepageUrl || scientistId).digest("hex").slice(0, 16),
        "inspire-hep",
        hit.created || now,
        now
      );
      scientistsAdded++;

      if (homepageUrl) {
        insertUpdate.run(
          `upd_prof_${hit.id}`,
          scientistId,
          homepageUrl,
          "profile_verified",
          `Verified affiliation at ${instResolved.name} (${instResolved.country}) & research tracks.`,
          hit.updated || now
        );
      }
    }

    // 3. Enrich with ORCID global Physics researchers (ORCID kept in orcid column only)
    const orcidTopics = [
      { q: "quantum optics", subfield: "Optics, Photonics & Lasers" },
      { q: "condensed matter physics", subfield: "Condensed Matter & Materials" },
      { q: "biophysics soft matter", subfield: "Biophysics & Soft Matter" },
      { q: "plasma physics fusion", subfield: "Plasma & Accelerator Physics" },
    ];

    const orcidResults = await mapWithConcurrency(orcidTopics, 2, async (topic) => {
      const data = await fetchJson<{
        "expanded-result"?: Array<{
          "orcid-id": string;
          "given-names"?: string;
          "family-names"?: string;
          "institution-name"?: string[];
        }>;
      }>(
        `https://pub.orcid.org/v3.0/expanded-search/?q=${encodeURIComponent(topic.q)}&rows=8`,
        10000
      );
      return { topic, rows: data?.["expanded-result"] || [] };
    });

    for (const { topic, rows } of orcidResults) {
      for (const row of rows) {
        const orcidId = row["orcid-id"];
        const fullName = `${row["given-names"] || ""} ${row["family-names"] || ""}`.trim();
        const instName = row["institution-name"]?.[0];
        if (!orcidId || !fullName || !instName) continue;

        const inferred = inferCountryFromName(instName);
        if (inferred.code === "UN") continue;

        const instResolved = await resolveInspireInstitution(null, instName);
        const scientistId = `orcid:${orcidId}`;

        upsertScientist.run(
          scientistId,
          fullName,
          "Research Scientist",
          JSON.stringify([topic.subfield]),
          JSON.stringify([]),
          instResolved.id,
          instResolved.name,
          instResolved.country,
          instResolved.country_code,
          instResolved.city,
          orcidId,
          null,
          null,
          null,
          null,
          null,
          `ORCID-verified researcher in ${topic.subfield} at ${instResolved.name}.`,
          0,
          0,
          now,
          now,
          "active",
          crypto.createHash("sha1").update(scientistId).digest("hex").slice(0, 16),
          "orcid",
          now,
          now
        );
        scientistsAdded++;
      }
    }

    // 4. Ingest Indian Physics faculty & lab webpages (IISc, IITs, IISERs, NISER, NITs, RRI)
    const { syncIndianPhysicsFaculty } = await import("./india-physics");
    const indiaRes = await syncIndianPhysicsFaculty();
    scientistsAdded += indiaRes.professorsAdded;

    db.prepare(
      `UPDATE sync_runs SET status = ?, scientists_added = ?, vacancies_added = ?, institutions_added = ?, finished_at = ? WHERE id = ?`
    ).run(
      "completed",
      scientistsAdded,
      vacanciesAdded,
      institutionsAdded,
      new Date().toISOString(),
      runId
    );

    return {
      scientistsAdded,
      vacanciesAdded,
      institutionsAdded,
      source: "inspire-hep+orcid+india-dept-directory",
    };
  } catch (err) {
    db.prepare(
      `UPDATE sync_runs SET status = ?, notes = ?, finished_at = ? WHERE id = ?`
    ).run(
      "failed",
      err instanceof Error ? err.message : "Unknown sync error",
      new Date().toISOString(),
      runId
    );
    throw err;
  }
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) AS count FROM scientists`).get<{ count: number }>();
  if (row && row.count > 0) return;

  if (!seedPromise) {
    seedPromise = syncPhysicsFromOpenSources()
      .then(() => undefined)
      .finally(() => {
        seedPromise = null;
      });
  }
  await seedPromise;
}
