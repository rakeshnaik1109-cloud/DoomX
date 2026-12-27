import crypto from "node:crypto";
import { getDb } from "../db";
import { extractHtmlMetadataAndText, extractVacanciesFromText } from "./extractor";

interface TargetScientistRow {
  id: string;
  name: string;
  subfields: string;
  institution_id: string | null;
  institution_name: string | null;
  country: string;
  country_code: string;
  city: string | null;
  email: string | null;
  homepage_url: string | null;
  lab_url: string | null;
  last_crawled_at: string | null;
  content_hash: string | null;
}

interface SnapshotRow {
  scientist_id: string;
  url: string;
  etag: string | null;
  last_modified: string | null;
  content_hash: string | null;
}

export interface PageCrawlOutcome {
  scientistId: string;
  scientistName: string;
  url: string;
  status: "unchanged" | "changed" | "unreachable" | "skipped_robots";
  httpStatus: number | null;
  vacanciesDetected: number;
  discoveredSubpages: string[];
  summary: string;
}

export interface CrawlRunSummary {
  runId: string;
  checked: number;
  changed: number;
  unchanged: number;
  unreachable: number;
  skippedRobots: number;
  vacanciesExtracted: number;
  outcomes: PageCrawlOutcome[];
}

const robotsCache = new Map<string, string[]>();

async function getDisallowedPaths(origin: string): Promise<string[]> {
  if (robotsCache.has(origin)) return robotsCache.get(origin)!;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      signal: controller.signal,
      headers: { "User-Agent": "DoomX-Academia-Monitor/0.1" },
    });
    if (!res.ok) {
      robotsCache.set(origin, []);
      return [];
    }
    const text = await res.text();
    const lines = text.split(/\r?\n/);
    let inWildcardSection = false;
    const disallowed: string[] = [];
    for (const raw of lines) {
      const line = raw.split("#")[0].trim();
      if (!line) continue;
      if (/^user-agent:\s*\*/i.test(line)) {
        inWildcardSection = true;
      } else if (/^user-agent:/i.test(line)) {
        inWildcardSection = false;
      } else if (inWildcardSection && /^disallow:\s*(.+)$/i.test(line)) {
        const path = line.replace(/^disallow:\s*/i, "").trim();
        if (path) disallowed.push(path);
      }
    }
    robotsCache.set(origin, disallowed);
    return disallowed;
  } catch {
    robotsCache.set(origin, []);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function isAllowedByRobots(urlStr: string): Promise<boolean> {
  try {
    const parsed = new URL(urlStr);
    const disallowed = await getDisallowedPaths(parsed.origin);
    return !disallowed.some((prefix) => parsed.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

async function fetchHtmlConditional(
  url: string,
  etag?: string | null,
  lastModified?: string | null
): Promise<{
  status: number;
  notModified: boolean;
  html: string | null;
  etag: string | null;
  lastModified: string | null;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const headers: Record<string, string> = {
    "User-Agent": "DoomX-Academia-Monitor/0.1 (+https://github.com/rakeshnaik1109-cloud/DoomX)",
    Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
  };
  if (etag) headers["If-None-Match"] = etag;
  if (lastModified) headers["If-Modified-Since"] = lastModified;

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers,
      redirect: "follow",
    });

    if (res.status === 304) {
      return {
        status: 304,
        notModified: true,
        html: null,
        etag: res.headers.get("etag") || etag || null,
        lastModified: res.headers.get("last-modified") || lastModified || null,
      };
    }

    if (!res.ok) {
      return {
        status: res.status,
        notModified: false,
        html: null,
        etag: null,
        lastModified: null,
      };
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return {
        status: res.status,
        notModified: false,
        html: null,
        etag: res.headers.get("etag"),
        lastModified: res.headers.get("last-modified"),
      };
    }

    const html = await res.text();
    return {
      status: res.status,
      notModified: false,
      html: html.slice(0, 350000),
      etag: res.headers.get("etag"),
      lastModified: res.headers.get("last-modified"),
    };
  } catch {
    return {
      status: 0,
      notModified: false,
      html: null,
      etag: null,
      lastModified: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function isCrawlableLabUrl(url: string | null): boolean {
  if (!url) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  // Skip ORCID/INSPIRE SPA profile pages when crawling for custom lab HTML
  if (/^https?:\/\/orcid\.org\//i.test(url)) return false;
  if (/^https?:\/\/inspirehep\.net\/authors\//i.test(url)) return false;
  return true;
}

export async function crawlScientistWebpages(options: {
  scientistId?: string;
  limit?: number;
} = {}): Promise<CrawlRunSummary> {
  const db = getDb();
  const now = new Date().toISOString();
  const runId = `crawl_${Date.now()}`;
  const limit = Math.min(20, Math.max(1, options.limit ?? 8));

  db.prepare(
    `INSERT INTO sync_runs (id, source, status, started_at) VALUES (?, ?, ?, ?)`
  ).run(runId, "webpage-monitor", "running", now);

  let targets: TargetScientistRow[] = [];

  if (options.scientistId) {
    const row = db
      .prepare(
        `
        SELECT id, name, subfields, institution_id, institution_name, country,
               country_code, city, email, homepage_url, lab_url,
               last_crawled_at, content_hash
        FROM scientists
        WHERE id = ?
      `
      )
      .get<TargetScientistRow>(options.scientistId);
    if (row) targets = [{ ...row }];
  } else {
    // Prioritize custom lab/department URLs (not generic ORCID/INSPIRE SPA URLs), least recently checked first
    const rows = db
      .prepare(
        `
        SELECT id, name, subfields, institution_id, institution_name, country,
               country_code, city, email, homepage_url, lab_url,
               last_crawled_at, content_hash
        FROM scientists
        WHERE (lab_url IS NOT NULL OR homepage_url IS NOT NULL)
        ORDER BY
          CASE
            WHEN source = 'community' THEN 0
            WHEN lab_url IS NOT NULL AND lab_url NOT LIKE '%inspirehep.net%' THEN 1
            WHEN homepage_url IS NOT NULL AND homepage_url NOT LIKE '%orcid.org%' AND homepage_url NOT LIKE '%inspirehep.net/authors/%' THEN 2
            ELSE 3
          END,
          last_crawled_at ASC
        LIMIT ?
      `
      )
      .all<TargetScientistRow>(limit * 2);

    targets = rows
      .map((r) => ({ ...r }))
      .filter((r) => isCrawlableLabUrl(r.lab_url) || isCrawlableLabUrl(r.homepage_url))
      .slice(0, limit);
  }

  const outcomes: PageCrawlOutcome[] = [];
  let changed = 0;
  let unchanged = 0;
  let unreachable = 0;
  let skippedRobots = 0;
  let vacanciesExtracted = 0;

  const upsertSnapshot = db.prepare(`
    INSERT INTO page_snapshots (
      scientist_id, url, etag, last_modified, content_hash, last_title,
      last_text_excerpt, discovered_links, last_status_code, last_checked_at, last_changed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(scientist_id) DO UPDATE SET
      url = excluded.url,
      etag = COALESCE(excluded.etag, page_snapshots.etag),
      last_modified = COALESCE(excluded.last_modified, page_snapshots.last_modified),
      content_hash = COALESCE(excluded.content_hash, page_snapshots.content_hash),
      last_title = COALESCE(excluded.last_title, page_snapshots.last_title),
      last_text_excerpt = COALESCE(excluded.last_text_excerpt, page_snapshots.last_text_excerpt),
      discovered_links = excluded.discovered_links,
      last_status_code = excluded.last_status_code,
      last_checked_at = excluded.last_checked_at,
      last_changed_at = COALESCE(excluded.last_changed_at, page_snapshots.last_changed_at)
  `);

  const insertVacancy = db.prepare(`
    INSERT OR IGNORE INTO vacancies (
      id, scientist_id, scientist_name, institution_id, institution_name,
      title, degree_level, field, subfield, country, country_code, city,
      description, funding_info, deadline, apply_url, source_url,
      contact_email, status, source, detected_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Physics', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'lab-crawler', ?, ?)
  `);

  const insertUpdate = db.prepare(`
    INSERT INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const sci of targets) {
    const targetUrl =
      (isCrawlableLabUrl(sci.lab_url) ? sci.lab_url : sci.homepage_url) ||
      sci.homepage_url ||
      sci.lab_url;

    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      continue;
    }

    const allowed = await isAllowedByRobots(targetUrl);
    if (!allowed) {
      skippedRobots++;
      outcomes.push({
        scientistId: sci.id,
        scientistName: sci.name,
        url: targetUrl,
        status: "skipped_robots",
        httpStatus: null,
        vacanciesDetected: 0,
        discoveredSubpages: [],
        summary: "Skipped due to robots.txt disallow directive.",
      });
      continue;
    }

    const existingSnap = db
      .prepare(`SELECT * FROM page_snapshots WHERE scientist_id = ?`)
      .get<SnapshotRow>(sci.id);

    const fetched = await fetchHtmlConditional(
      targetUrl,
      existingSnap?.etag,
      existingSnap?.last_modified
    );

    if (fetched.notModified) {
      unchanged++;
      db.prepare(
        `UPDATE scientists SET last_crawled_at = ?, webpage_status = 'active' WHERE id = ?`
      ).run(now, sci.id);
      upsertSnapshot.run(
        sci.id,
        targetUrl,
        fetched.etag,
        fetched.lastModified,
        existingSnap?.content_hash || sci.content_hash,
        null,
        null,
        "[]",
        304,
        now,
        null
      );
      outcomes.push({
        scientistId: sci.id,
        scientistName: sci.name,
        url: targetUrl,
        status: "unchanged",
        httpStatus: 304,
        vacanciesDetected: 0,
        discoveredSubpages: [],
        summary: "HTTP 304 Not Modified — content unchanged since last check.",
      });
      continue;
    }

    if (!fetched.html) {
      unreachable++;
      db.prepare(
        `UPDATE scientists SET last_crawled_at = ?, webpage_status = 'unreachable' WHERE id = ?`
      ).run(now, sci.id);
      upsertSnapshot.run(
        sci.id,
        targetUrl,
        null,
        null,
        existingSnap?.content_hash || null,
        null,
        null,
        "[]",
        fetched.status || 0,
        now,
        null
      );
      outcomes.push({
        scientistId: sci.id,
        scientistName: sci.name,
        url: targetUrl,
        status: "unreachable",
        httpStatus: fetched.status || null,
        vacanciesDetected: 0,
        discoveredSubpages: [],
        summary: `Could not fetch HTML (status ${fetched.status || "timeout"}).`,
      });
      continue;
    }

    const parsed = extractHtmlMetadataAndText(fetched.html, targetUrl);
    let combinedText = parsed.text;
    const discoveredLinks = parsed.candidateLinks;

    // Inspect top recruitment subpage if present and permitted by robots.txt
    if (discoveredLinks.length > 0 && (await isAllowedByRobots(discoveredLinks[0]))) {
      const subFetch = await fetchHtmlConditional(discoveredLinks[0]);
      if (subFetch.html) {
        const subParsed = extractHtmlMetadataAndText(subFetch.html, discoveredLinks[0]);
        combinedText = `${combinedText}\n${subParsed.text}`;
      }
    }

    const newHash = crypto
      .createHash("sha256")
      .update(combinedText)
      .digest("hex")
      .slice(0, 24);

    const prevHash = existingSnap?.content_hash || null;
    const isChanged = !prevHash || prevHash !== newHash;

    let sciSubfields: string[] = [];
    try {
      sciSubfields = JSON.parse(sci.subfields || "[]");
    } catch {
      sciSubfields = [];
    }
    const fallbackSubfield = sciSubfields[0] || "High Energy & Particle Physics";

    let pageVacanciesFound = 0;

    if (isChanged) {
      changed++;
      const extracted = extractVacanciesFromText(
        combinedText,
        discoveredLinks[0] || targetUrl,
        fallbackSubfield
      );

      const seenRunKeys = new Set<string>();
      for (const vac of extracted) {
        const dedupeKey = `${sci.id}:${vac.degree_level}:${vac.source_url}`;
        if (seenRunKeys.has(dedupeKey)) continue;
        seenRunKeys.add(dedupeKey);
        const vacHash = crypto
          .createHash("sha1")
          .update(dedupeKey)
          .digest("hex")
          .slice(0, 12);
        const vacId = `crawl-vac:${vacHash}`;
        const existingVac = db
          .prepare(
            `SELECT id FROM vacancies WHERE id = ? OR (scientist_id = ? AND degree_level = ? AND source_url = ?)`
          )
          .get(vacId, sci.id, vac.degree_level, vac.source_url);

        if (!existingVac) {
          insertVacancy.run(
            vacId,
            sci.id,
            sci.name,
            sci.institution_id,
            sci.institution_name,
            vac.title,
            vac.degree_level,
            vac.subfield,
            sci.country,
            sci.country_code,
            sci.city,
            vac.description,
            vac.funding_info,
            vac.deadline,
            vac.source_url,
            targetUrl,
            sci.email,
            now,
            now
          );
          pageVacanciesFound++;
          vacanciesExtracted++;
        }
      }

      const updateType =
        pageVacanciesFound > 0 ? "vacancy_detected" : "news_update";
      const summary =
        pageVacanciesFound > 0
          ? `Detected ${pageVacanciesFound} opening(s) on ${parsed.title || targetUrl}`
          : `Verified live webpage (${parsed.title || targetUrl}) — snapshot updated`;

      insertUpdate.run(
        `upd_crawl_${crypto.randomBytes(6).toString("hex")}`,
        sci.id,
        targetUrl,
        updateType,
        summary,
        now
      );

      db.prepare(
        `UPDATE scientists SET last_crawled_at = ?, last_webpage_update_at = ?, webpage_status = 'active', content_hash = ? WHERE id = ?`
      ).run(now, now, newHash, sci.id);

      upsertSnapshot.run(
        sci.id,
        targetUrl,
        fetched.etag,
        fetched.lastModified,
        newHash,
        parsed.title || null,
        (parsed.description || combinedText.slice(0, 280)) || null,
        JSON.stringify(discoveredLinks),
        fetched.status,
        now,
        now
      );

      outcomes.push({
        scientistId: sci.id,
        scientistName: sci.name,
        url: targetUrl,
        status: "changed",
        httpStatus: fetched.status,
        vacanciesDetected: pageVacanciesFound,
        discoveredSubpages: discoveredLinks,
        summary,
      });
    } else {
      unchanged++;
      db.prepare(
        `UPDATE scientists SET last_crawled_at = ?, webpage_status = 'active' WHERE id = ?`
      ).run(now, sci.id);

      upsertSnapshot.run(
        sci.id,
        targetUrl,
        fetched.etag,
        fetched.lastModified,
        newHash,
        parsed.title || null,
        null,
        JSON.stringify(discoveredLinks),
        fetched.status,
        now,
        null
      );

      outcomes.push({
        scientistId: sci.id,
        scientistName: sci.name,
        url: targetUrl,
        status: "unchanged",
        httpStatus: fetched.status,
        vacanciesDetected: 0,
        discoveredSubpages: discoveredLinks,
        summary: "Page text hash matches stored snapshot — no changes.",
      });
    }
  }

  db.prepare(
    `UPDATE sync_runs SET status = ?, vacancies_added = ?, notes = ?, finished_at = ? WHERE id = ?`
  ).run(
    "completed",
    vacanciesExtracted,
    `Checked ${outcomes.length} pages (${changed} changed, ${unchanged} unchanged, ${unreachable} unreachable)`,
    new Date().toISOString(),
    runId
  );

  return {
    runId,
    checked: outcomes.length,
    changed,
    unchanged,
    unreachable,
    skippedRobots,
    vacanciesExtracted,
    outcomes,
  };
}

export async function crawlLabVacanciesBatch(options: {
  countryCode?: string;
  limit?: number;
  concurrency?: number;
} = {}): Promise<{
  scanned: number;
  reachable: number;
  vacanciesFound: number;
  professorsHiring: number;
}> {
  const db = getDb();
  const now = new Date().toISOString();
  const limit = Math.min(200, Math.max(10, options.limit ?? 90));
  const concurrency = Math.min(12, Math.max(2, options.concurrency ?? 8));
  const whereCountry = options.countryCode ? "AND country_code = ?" : "";

  const rows = db
    .prepare(
      `
      SELECT id, name, primary_field, subfields, institution_id, institution_name,
             country, country_code, city, email, homepage_url, lab_url
      FROM scientists
      WHERE lab_url IS NOT NULL
        AND lab_url NOT LIKE '%orcid.org%'
        AND lab_url NOT LIKE '%inspirehep.net%'
        AND lab_url NOT LIKE '%#%'
        ${whereCountry}
      ORDER BY
        CASE
          WHEN lab_url LIKE '%~%' THEN 0
          WHEN lab_url LIKE '%sites.google.com%' OR lab_url LIKE '%github.io%' OR lab_url LIKE '%wixsite.com%' THEN 1
          WHEN lab_url LIKE 'https://home.%' OR lab_url LIKE 'https://web.%' OR lab_url LIKE 'http://web.%' THEN 2
          WHEN lab_url LIKE '%lab%' OR lab_url LIKE '%group%' THEN 3
          ELSE 4
        END,
        CASE WHEN email IS NOT NULL THEN 0 ELSE 1 END,
        last_crawled_at ASC
      LIMIT ?
    `
    )
    .all<TargetScientistRow & { primary_field: string }>(
      ...(options.countryCode ? [options.countryCode, limit] : [limit])
    );

  const insertVacancy = db.prepare(`
    INSERT OR IGNORE INTO vacancies (
      id, scientist_id, scientist_name, institution_id, institution_name,
      title, degree_level, field, subfield, country, country_code, city,
      description, funding_info, deadline, apply_url, source_url,
      contact_email, status, source, detected_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'lab-crawler', ?, ?)
  `);

  const insertUpdate = db.prepare(`
    INSERT OR IGNORE INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, 'vacancy_detected', ?, ?)
  `);

  let reachable = 0;
  let vacanciesFound = 0;
  let professorsHiring = 0;
  let idx = 0;

  async function worker() {
    while (idx < rows.length) {
      const sci = rows[idx++];
      const url = sci.lab_url;
      if (!url || !isCrawlableLabUrl(url)) continue;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      let html: string | null = null;
      let finalUrl = url;
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          redirect: "follow",
          headers: {
            "User-Agent": "DoomX-Academia-Monitor/0.2 (+https://github.com/rakeshnaik1109-cloud/DoomX)",
            Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
          },
        });
        if (!res.ok) continue;
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("html")) continue;
        finalUrl = res.url || url;
        html = (await res.text()).slice(0, 220000);
      } catch {
        continue;
      } finally {
        clearTimeout(timer);
      }

      if (!html) continue;
      reachable++;

      let fallbackSubfield = "Condensed Matter & Materials";
      try {
        const parsedSf = JSON.parse(sci.subfields || "[]") as string[];
        if (parsedSf[0]) fallbackSubfield = parsedSf[0];
      } catch {
        // keep default
      }

      const parsed = extractHtmlMetadataAndText(html, finalUrl);
      let detected = extractVacanciesFromText(
        parsed.text,
        finalUrl,
        fallbackSubfield
      );

      // If no opening on homepage, peek at top 1 recruitment subpage under the SAME faculty path
      if (detected.length === 0 && parsed.candidateLinks.length > 0) {
        let basePathPrefix = "/";
        try {
          const b = new URL(finalUrl);
          const tilde = b.pathname.match(/^(\/~[^/]+\/)/);
          basePathPrefix = tilde ? tilde[1] : b.pathname.replace(/[^/]*$/, "");
        } catch {
          basePathPrefix = "/";
        }
        const joinLink = parsed.candidateLinks.find((l) => {
          try {
            const p = new URL(l);
            return (
              p.pathname.startsWith(basePathPrefix) &&
              /(position|opening|vacanc|join|opportunit|recruit|phd|postdoc)/i.test(l)
            );
          } catch {
            return false;
          }
        });
        if (joinLink) {
          const c2 = new AbortController();
          const t2 = setTimeout(() => c2.abort(), 4500);
          try {
            const r2 = await fetch(joinLink, {
              signal: c2.signal,
              headers: {
                "User-Agent": "DoomX-Academia-Monitor/0.2",
                Accept: "text/html,*/*;q=0.8",
              },
            });
            if (r2.ok && (r2.headers.get("content-type") || "").includes("html")) {
              const subHtml = (await r2.text()).slice(0, 180000);
              const subParsed = extractHtmlMetadataAndText(subHtml, joinLink);
              detected = extractVacanciesFromText(
                subParsed.text,
                joinLink,
                fallbackSubfield
              );
            }
          } catch {
            // ignore subpage error
          } finally {
            clearTimeout(t2);
          }
        }
      }

      if (detected.length > 0) {
        const seenDegUrl = new Set<string>();
        const deduped = detected.filter((v) => {
          const k = `${v.degree_level}:${v.source_url}`;
          if (seenDegUrl.has(k)) return false;
          seenDegUrl.add(k);
          return true;
        });
        professorsHiring++;
        for (const vac of deduped.slice(0, 2)) {
          const vacId = `lab:${crypto
            .createHash("sha1")
            .update(`${sci.id}:${vac.degree_level}:${vac.source_url}`)
            .digest("hex")
            .slice(0, 14)}`;
          const res = insertVacancy.run(
            vacId,
            sci.id,
            sci.name,
            sci.institution_id,
            sci.institution_name,
            vac.title,
            vac.degree_level,
            sci.primary_field || "Physics",
            vac.subfield,
            sci.country,
            sci.country_code,
            sci.city,
            vac.description,
            vac.funding_info,
            vac.deadline,
            vac.source_url,
            vac.source_url,
            sci.email,
            now,
            now
          );
          if (res.changes > 0) {
            vacanciesFound++;
            insertUpdate.run(
              `upd_vac_${vacId.slice(4)}`,
              sci.id,
              vac.source_url,
              `Detected ${vac.degree_level} opening on ${sci.name}'s lab page: ${vac.title.slice(0, 110)}`,
              now
            );
          }
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  return {
    scanned: rows.length,
    reachable,
    vacanciesFound,
    professorsHiring,
  };
}
