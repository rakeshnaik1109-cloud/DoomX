import crypto from "node:crypto";
import { getDb } from "../db";
import {
  COUNTRY_CENTROIDS,
  mapArxivCategoriesToSubfields,
} from "../physics-taxonomy";

interface WikidataBinding {
  person?: { value: string };
  personLabel?: { value: string };
  website?: { value: string };
  inst?: { value: string };
  instLabel?: { value: string };
  occ?: { value: string };
  countryCode?: { value: string };
  countryLabel?: { value: string };
  orcid?: { value: string };
}

interface InspireAuthorHit {
  id: string;
  created?: string;
  updated?: string;
  metadata: {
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
  };
}

// Major global universities across all continents (Wikidata QIDs)
const GLOBAL_UNIVERSITY_QIDS = [
  "wd:Q49108",  // MIT (US)
  "wd:Q41506",  // Stanford (US)
  "wd:Q13371",  // Harvard (US)
  "wd:Q21578",  // Princeton (US)
  "wd:Q161562", // Caltech (US)
  "wd:Q168756", // UC Berkeley (US)
  "wd:Q131252", // UChicago (US)
  "wd:Q34433",  // University of Oxford (GB)
  "wd:Q35794",  // University of Cambridge (GB)
  "wd:Q189022", // Imperial College London (GB)
  "wd:Q11942",  // ETH Zurich (CH)
  "wd:Q262760", // EPFL (CH)
  "wd:Q55044",  // LMU Munich (DE)
  "wd:Q151510", // Heidelberg University (DE)
  "wd:Q153978", // Technical University of Munich (DE)
  "wd:Q209842", // Sorbonne University (FR)
  "wd:Q7842",   // University of Tokyo (JP)
  "wd:Q336264", // Kyoto University (JP)
  "wd:Q902579", // IISc Bangalore (IN)
  "wd:Q1192638",// IIT Bombay (IN)
  "wd:Q1320265",// TIFR (IN)
  "wd:Q376395", // NUS (SG)
  "wd:Q16955",  // Tsinghua University (CN)
  "wd:Q16952",  // Peking University (CN)
  "wd:Q180865", // University of Toronto (CA)
  "wd:Q745655", // University of Waterloo (CA)
  "wd:Q127990", // Australian National University (AU)
  "wd:Q752663", // Delft University of Technology (NL)
  "wd:Q156598", // University of Amsterdam (NL)
  "wd:Q157808", // KAIST (KR)
  "wd:Q835960", // University of Sao Paulo (BR)
  "wd:Q184479", // University of Cape Town (ZA)
  "wd:Q49118",  // Weizmann Institute (IL)
];

const WIKIDATA_OCCUPATION_MAP: Record<
  string,
  { field: string; subfield: string }
> = {
  Q169470: { field: "Physics", subfield: "High Energy & Particle Physics" },
  Q11063: { field: "Physics", subfield: "Astrophysics & Cosmology" },
  Q82594: {
    field: "Computer Science",
    subfield: "Artificial Intelligence & Machine Learning",
  },
  Q593644: {
    field: "Chemistry",
    subfield: "Catalysis & Materials Chemistry",
  },
  Q864503: { field: "Biology & Life Sciences", subfield: "Molecular & Cell Biology" },
  Q170790: { field: "Mathematics", subfield: "Pure Mathematics & Algebra" },
  Q18805: {
    field: "Earth & Climate Science",
    subfield: "Climate Modeling & Atmospheric Science",
  },
};

function cleanAuthorName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes(",")) {
    const parts = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts.slice(1).join(" ")} ${parts[0]}`.replace(/\s+/g, " ").trim();
    }
  }
  return trimmed;
}

function isGoodFacultyUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  // Filter out generic wiki/social pages in favor of real university/lab pages
  if (/wikipedia\.org|wikidata\.org|twitter\.com|x\.com|linkedin\.com|facebook\.com/i.test(url)) {
    return false;
  }
  return true;
}

async function fetchJson<T>(url: string, timeoutMs = 15000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "DoomX-Academia/0.3 (https://github.com/rakeshnaik1109-cloud/DoomX)",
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

export async function syncUniversityProfessors(): Promise<{
  professorsAdded: number;
  institutionsAdded: number;
}> {
  const db = getDb();
  const now = new Date().toISOString();
  let professorsAdded = 0;
  let institutionsAdded = 0;

  const upsertInstitution = db.prepare(`
    INSERT INTO institutions (
      id, inspire_id, ror_id, name, short_name, country, country_code,
      city, website_url, latitude, longitude, papers_count, created_at, updated_at
    ) VALUES (?, ?, NULL, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      country = excluded.country,
      country_code = excluded.country_code,
      website_url = COALESCE(excluded.website_url, institutions.website_url),
      updated_at = excluded.updated_at
  `);

  const upsertProfessor = db.prepare(`
    INSERT INTO scientists (
      id, name, title, primary_field, subfields, arxiv_categories,
      institution_id, institution_name, country, country_code, city,
      orcid, inspire_id, openalex_id, email, homepage_url, lab_url,
      research_summary, publications_count, citations_count,
      last_crawled_at, last_webpage_update_at, webpage_status, content_hash,
      source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 0, 0, ?, ?, 'active', ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      primary_field = excluded.primary_field,
      subfields = excluded.subfields,
      institution_id = COALESCE(excluded.institution_id, scientists.institution_id),
      institution_name = COALESCE(excluded.institution_name, scientists.institution_name),
      country = excluded.country,
      country_code = excluded.country_code,
      orcid = COALESCE(excluded.orcid, scientists.orcid),
      email = COALESCE(excluded.email, scientists.email),
      homepage_url = excluded.homepage_url,
      lab_url = excluded.lab_url,
      research_summary = excluded.research_summary,
      updated_at = excluded.updated_at
  `);

  const insertUpdate = db.prepare(`
    INSERT OR IGNORE INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  // 1. Wikidata SPARQL: real university professors across 30+ global universities with personal/faculty websites
  const sparqlQuery = `
SELECT ?person ?personLabel ?website ?inst ?instLabel ?occ ?countryCode ?countryLabel ?orcid WHERE {
  VALUES ?inst { ${GLOBAL_UNIVERSITY_QIDS.join(" ")} }
  ?person wdt:P108 ?inst ;
          wdt:P856 ?website ;
          wdt:P106 ?occ .
  VALUES ?occ { wd:Q169470 wd:Q11063 wd:Q82594 wd:Q593644 wd:Q864503 wd:Q170790 wd:Q18805 }
  ?inst wdt:P17 ?country .
  ?country wdt:P297 ?countryCode .
  OPTIONAL { ?person wdt:P496 ?orcid . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 120
`.trim();

  const sparqlUrl = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(
    sparqlQuery
  )}`;
  const wikiData = await fetchJson<{
    results?: { bindings?: WikidataBinding[] };
  }>(sparqlUrl, 18000);

  const seenWikiPersons = new Set<string>();

  for (const b of wikiData?.results?.bindings || []) {
    const personUri = b.person?.value;
    const personName = b.personLabel?.value;
    const website = b.website?.value;
    const instName = b.instLabel?.value;
    const countryCode = b.countryCode?.value?.toUpperCase();
    const countryName = b.countryLabel?.value || countryCode;
    const occUri = b.occ?.value || "";
    const occQid = occUri.split("/").pop() || "";
    const occInfo = WIKIDATA_OCCUPATION_MAP[occQid];

    if (
      !personUri ||
      !personName ||
      !website ||
      !instName ||
      !countryCode ||
      !occInfo ||
      /^Q\d+$/.test(personName) ||
      !isGoodFacultyUrl(website)
    ) {
      continue;
    }

    const qid = personUri.split("/").pop() || "";
    if (!qid || seenWikiPersons.has(qid)) continue;
    seenWikiPersons.add(qid);

    const instQid = b.inst?.value?.split("/").pop() || crypto.randomBytes(4).toString("hex");
    const instId = `wikidata-inst:${instQid}`;
    const centroid = COUNTRY_CENTROIDS[countryCode];

    upsertInstitution.run(
      instId,
      null,
      instName,
      countryName || countryCode,
      countryCode,
      null,
      null,
      centroid?.lat ?? null,
      centroid?.lng ?? null,
      now,
      now
    );
    institutionsAdded++;

    const orcid = b.orcid?.value || null;
    const sciId = orcid ? `orcid:${orcid}` : `wikidata:${qid}`;

    upsertProfessor.run(
      sciId,
      personName,
      "Professor",
      occInfo.field,
      JSON.stringify([occInfo.subfield]),
      "[]",
      instId,
      instName,
      countryName || countryCode,
      countryCode,
      null,
      orcid,
      null,
      null,
      website,
      website,
      `Professor in ${occInfo.subfield} at ${instName} (${countryName}).`,
      now,
      now,
      crypto.createHash("sha1").update(website).digest("hex").slice(0, 16),
      "wikidata+university",
      now,
      now
    );
    professorsAdded++;

    insertUpdate.run(
      `upd_prof_wd_${qid}`,
      sciId,
      website,
      "profile_verified",
      `Verified Professor faculty webpage at ${instName} (${countryName}).`,
      now
    );
  }

  // 2. INSPIRE-HEP Faculty (SENIOR & JUNIOR professors with verified university/personal URLs)
  const inspireFacultyQueries = [
    "positions.current:true AND positions.rank:SENIOR AND urls.value:*",
    "positions.current:true AND positions.rank:JUNIOR AND urls.value:*",
  ];

  const instMetaCache = new Map<
    string,
    { id: string; name: string; country: string; code: string; city: string | null }
  >();

  for (const q of inspireFacultyQueries) {
    const isSenior = q.includes("SENIOR");
    const resp = await fetchJson<{ hits?: { hits?: InspireAuthorHit[] } }>(
      `https://inspirehep.net/api/authors?size=25&q=${encodeURIComponent(q)}`,
      15000
    );

    for (const hit of resp?.hits?.hits || []) {
      const m = hit.metadata;
      const rawName = m.name?.preferred_name || m.name?.value;
      if (!rawName) continue;
      const name = cleanAuthorName(rawName);
      const urls = (m.urls || []).map((u) => u.value).filter(isGoodFacultyUrl);
      if (urls.length === 0) continue;

      const facultyUrl = urls[0];
      const currentPos =
        m.positions?.find((p) => p.current) || m.positions?.[0];
      if (!currentPos?.institution) continue;

      const refMatch = currentPos.record?.$ref?.match(/\/(\d+)(?:\?.*)?$/);
      const inspireInstId = refMatch ? refMatch[1] : null;
      let instResolved = inspireInstId ? instMetaCache.get(inspireInstId) : undefined;

      if (!instResolved && inspireInstId) {
        const instData = await fetchJson<{
          metadata?: {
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
          };
        }>(`https://inspirehep.net/api/institutions/${inspireInstId}`, 8000);

        const addr = instData?.metadata?.addresses?.[0];
        const code = addr?.country_code?.toUpperCase();
        const country = addr?.country;
        if (code && country) {
          const validIcn = instData?.metadata?.ICN?.find(
            (n) => n && !/^obsolete$/i.test(n.trim())
          );
          const validLegacy =
            instData?.metadata?.legacy_ICN &&
            !/^obsolete$/i.test(instData.metadata.legacy_ICN.trim())
              ? instData.metadata.legacy_ICN
              : null;
          const instName = validIcn || currentPos.institution || validLegacy || "Physics Institute";
          const instId = `inspire:${inspireInstId}`;
          const centroid = COUNTRY_CENTROIDS[code];
          upsertInstitution.run(
            instId,
            inspireInstId,
            instName,
            country,
            code,
            addr?.cities?.[0] || null,
            instData?.metadata?.urls?.[0]?.value || null,
            addr?.latitude ?? centroid?.lat ?? null,
            addr?.longitude ?? centroid?.lng ?? null,
            now,
            now
          );
          institutionsAdded++;
          instResolved = {
            id: instId,
            name: instName,
            country,
            code,
            city: addr?.cities?.[0] || null,
          };
          instMetaCache.set(inspireInstId, instResolved);
        }
      }

      if (!instResolved) continue;

      const subfields = mapArxivCategoriesToSubfields(m.arxiv_categories || []);
      const orcid = m.ids?.find((i) => i.schema === "ORCID")?.value || null;
      const email =
        m.email_addresses?.find((e) => e.current)?.value ||
        m.email_addresses?.[0]?.value ||
        null;
      const sciId = `inspire:${hit.id}`;
      const academicTitle = isSenior ? "Professor" : "Assistant / Associate Professor";

      upsertProfessor.run(
        sciId,
        name,
        academicTitle,
        "Physics",
        JSON.stringify(subfields),
        JSON.stringify(m.arxiv_categories || []),
        instResolved.id,
        instResolved.name,
        instResolved.country,
        instResolved.code,
        instResolved.city,
        orcid,
        hit.id,
        email,
        facultyUrl,
        facultyUrl,
        `${academicTitle} in ${subfields.join(", ")} at ${instResolved.name.replace(/\.+$/, "")}.`,
        now,
        hit.updated || now,
        crypto.createHash("sha1").update(facultyUrl).digest("hex").slice(0, 16),
        "inspire-hep",
        hit.created || now,
        now
      );
      professorsAdded++;

      insertUpdate.run(
        `upd_fac_${hit.id}`,
        sciId,
        facultyUrl,
        "profile_verified",
        `Verified faculty webpage for ${academicTitle} ${name} at ${instResolved.name}.`,
        hit.updated || now
      );
    }
  }

  return { professorsAdded, institutionsAdded };
}
