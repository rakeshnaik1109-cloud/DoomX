import crypto from "node:crypto";
import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../db";
import {
  COUNTRY_CENTROIDS,
  isDirectFacultyOrLabUrl,
  stripHtml,
} from "../physics-taxonomy";

dns.setDefaultResultOrder("ipv4first");

export interface ParsedFaculty {
  name: string;
  title: string;
  email: string | null;
  facultyUrl: string;
  labUrl: string | null;
  researchTopics: string | null;
  subfield: string;
  field?: string;
}

export interface InstituteSpec {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  website: string;
}

export const INSTITUTES: Record<string, InstituteSpec> = {
  iisc: {
    id: "in:iisc-bangalore",
    name: "IISc Bangalore",
    city: "Bengaluru",
    lat: 13.0219,
    lng: 77.5671,
    website: "https://physics.iisc.ac.in",
  },
  iitm: {
    id: "in:iit-madras",
    name: "IIT Madras",
    city: "Chennai",
    lat: 12.9915,
    lng: 80.2337,
    website: "https://physics.iitm.ac.in",
  },
  iitb: {
    id: "in:iit-bombay",
    name: "IIT Bombay",
    city: "Mumbai",
    lat: 19.1334,
    lng: 72.9133,
    website: "https://www.phy.iitb.ac.in",
  },
  iitd: {
    id: "in:iit-delhi",
    name: "IIT Delhi",
    city: "New Delhi",
    lat: 28.545,
    lng: 77.1926,
    website: "https://physics.iitd.ac.in",
  },
  iitk: {
    id: "in:iit-kanpur",
    name: "IIT Kanpur",
    city: "Kanpur",
    lat: 26.5123,
    lng: 80.2329,
    website: "https://www.iitk.ac.in/phy",
  },
  iitg: {
    id: "in:iit-guwahati",
    name: "IIT Guwahati",
    city: "Guwahati",
    lat: 26.1878,
    lng: 91.6916,
    website: "https://www.iitg.ac.in/phy",
  },
  iitr: {
    id: "in:iit-roorkee",
    name: "IIT Roorkee",
    city: "Roorkee",
    lat: 29.8649,
    lng: 77.8965,
    website: "https://iitr.ac.in",
  },
  iitbhu: {
    id: "in:iit-bhu",
    name: "IIT (BHU) Varanasi",
    city: "Varanasi",
    lat: 25.2623,
    lng: 82.9894,
    website: "https://www.iitbhu.ac.in",
  },
  iiserp: {
    id: "in:iiser-pune",
    name: "IISER Pune",
    city: "Pune",
    lat: 18.5451,
    lng: 73.8065,
    website: "https://www.iiserpune.ac.in",
  },
  iiserk: {
    id: "in:iiser-kolkata",
    name: "IISER Kolkata",
    city: "Mohanpur",
    lat: 22.9638,
    lng: 88.5245,
    website: "https://physics.iiserkol.ac.in",
  },
  iiserm: {
    id: "in:iiser-mohali",
    name: "IISER Mohali",
    city: "Mohali",
    lat: 30.6652,
    lng: 76.7295,
    website: "https://www.iisermohali.ac.in",
  },
  iisertvm: {
    id: "in:iiser-tvm",
    name: "IISER Thiruvananthapuram",
    city: "Thiruvananthapuram",
    lat: 8.6808,
    lng: 77.1365,
    website: "https://www.iisertvm.ac.in",
  },
  niser: {
    id: "in:niser-bhubaneswar",
    name: "NISER Bhubaneswar",
    city: "Bhubaneswar",
    lat: 20.1726,
    lng: 85.6852,
    website: "https://www.niser.ac.in/sps",
  },
  nitt: {
    id: "in:nit-trichy",
    name: "NIT Tiruchirappalli",
    city: "Tiruchirappalli",
    lat: 10.7589,
    lng: 78.8132,
    website: "https://www.nitt.edu/home/academics/departments/physics",
  },
  nitr: {
    id: "in:nit-rourkela",
    name: "NIT Rourkela",
    city: "Rourkela",
    lat: 22.2533,
    lng: 84.9012,
    website: "https://www.nitrkl.ac.in/PH",
  },
  nitk: {
    id: "in:nit-surathkal",
    name: "NITK Surathkal",
    city: "Mangaluru",
    lat: 13.0108,
    lng: 74.7943,
    website: "https://physics.nitk.ac.in",
  },
  rri: {
    id: "in:rri-bangalore",
    name: "Raman Research Institute (RRI)",
    city: "Bengaluru",
    lat: 13.013,
    lng: 77.5819,
    website: "https://www.rri.res.in",
  },
  tifr: {
    id: "in:tifr-mumbai",
    name: "TIFR Mumbai",
    city: "Mumbai",
    lat: 18.9073,
    lng: 72.8058,
    website: "https://www.tifr.res.in",
  },
  iucaa: {
    id: "in:iucaa-pune",
    name: "IUCAA Pune",
    city: "Pune",
    lat: 18.5546,
    lng: 73.8253,
    website: "https://www.iucaa.in",
  },
  nitc: {
    id: "in:nit-calicut",
    name: "NIT Calicut",
    city: "Kozhikode",
    lat: 11.3216,
    lng: 75.9336,
    website: "https://nitc.ac.in",
  },
  snbncbs: {
    id: "in:snbncbs-kolkata",
    name: "S.N. Bose National Centre (SNBNCBS)",
    city: "Kolkata",
    lat: 22.5819,
    lng: 88.4143,
    website: "https://www.bose.res.in",
  },
  icts: {
    id: "in:icts-bangalore",
    name: "ICTS-TIFR Bangalore",
    city: "Bengaluru",
    lat: 13.1497,
    lng: 77.5159,
    website: "https://www.icts.res.in",
  },
  iop: {
    id: "in:iop-bhubaneswar",
    name: "IOP Bhubaneswar",
    city: "Bhubaneswar",
    lat: 20.3079,
    lng: 85.8304,
    website: "https://www.iopb.res.in",
  },
  iitmandi: {
    id: "in:iit-mandi",
    name: "IIT Mandi",
    city: "Mandi",
    lat: 31.7754,
    lng: 76.9861,
    website: "https://sps.iitmandi.ac.in",
  },
  iiserbpr: {
    id: "in:iiser-berhampur",
    name: "IISER Berhampur",
    city: "Berhampur",
    lat: 19.2994,
    lng: 84.892,
    website: "https://www.iiserbpr.ac.in",
  },
};

function mapPhysicsTopicToSubfield(text: string): string {
  const lower = text.toLowerCase();
  if (/quantum comput|quantum information|qubit|entanglement/i.test(lower)) {
    return "Quantum Information & Computing";
  }
  if (/astro|cosmol|galax|solar|exoplanet|radio astronomy|pulsar/i.test(lower)) {
    return "Astrophysics & Cosmology";
  }
  if (/optic|photonic|laser|ultrafast|nonlinear/i.test(lower)) {
    return "Optics, Photonics & Lasers";
  }
  if (/high energy|particle|hep|neutrino|quark|collider|string|gauge|field theory/i.test(lower)) {
    return "High Energy & Particle Physics";
  }
  if (/biophys|soft matter|active matter|biological|polymer|liquid crystal/i.test(lower)) {
    return "Biophysics & Soft Matter";
  }
  if (/nuclear|hadron|heavy ion|ultracold/i.test(lower)) {
    return "Nuclear & Hadronic Physics";
  }
  if (/gravit|relativit|black hole|ligo/i.test(lower)) {
    return "Gravitational & Relativistic Physics";
  }
  if (/plasma|fusion|accelerator/i.test(lower)) {
    return "Plasma & Accelerator Physics";
  }
  if (/condensed|superconduct|magnet|spintronic|material|solid state|graphene|nanostructure|2d/i.test(lower)) {
    return "Condensed Matter & Materials";
  }
  return "Condensed Matter & Materials";
}

export function toTitleCase(name: string): string {
  const trimmed = name
    .replace(/^[->\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 3) {
    return trimmed
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return trimmed;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\s*\[\s*at\s*\]\s*/gi, "@")
    .replace(/\s*\(\s*at\s*\)\s*/gi, "@")
    .replace(/\s+AT\s+/g, "@")
    .replace(/\s*\[\s*dot\s*\]\s*/gi, ".")
    .replace(/\s*\(\s*dot\s*\)\s*/gi, ".")
    .replace(/\s+DOT\s+/g, ".")
    .replace(/\s+/g, "")
    .trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned) ? cleaned : null;
}

export function normalizeTitle(raw: string | null | undefined): string {
  const t = stripHtml(raw || "").trim();
  if (/associate\s+prof/i.test(t)) return "Associate Professor";
  if (/assistant\s+prof/i.test(t)) return "Assistant Professor";
  if (/senior\s+prof/i.test(t)) return "Senior Professor";
  if (/reader/i.test(t)) return t;
  if (/chair\s+prof|honorary\s+prof|emeritus/i.test(t)) return t;
  if (/professor/i.test(t)) return "Professor";
  return t || "Professor";
}

export async function fetchText(
  url: string,
  timeoutMs = 15000,
  retries = 1
): Promise<string | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; DoomX-Academia/0.5)",
          Accept: "text/html,application/json,*/*;q=0.8",
        },
      });
      if (!res.ok) {
        if (attempt < retries && res.status >= 500) continue;
        return null;
      }
      return await res.text();
    } catch {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const cur = i++;
      out[cur] = await fn(items[cur]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return out;
}

async function scrapeIISc(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://physics.iisc.ac.in/faculty-all/");
  if (!html) return [];

  const cards = html.split('<div class="peoplebox">').slice(1);
  const initial: ParsedFaculty[] = [];
  for (const card of cards) {
    const linkMatch = card.match(
      /<span class="name">\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (!linkMatch) continue;
    const facultyUrl = linkMatch[1].trim();
    const name = toTitleCase(stripHtml(linkMatch[2]));
    const afterName = card.slice(linkMatch.index! + linkMatch[0].length);
    const rankMatch = afterName.match(/<\/span>\s*<br\s*\/?>\s*([^<]+)/i);
    const title = normalizeTitle(rankMatch?.[1]);
    const emailMatch = card.match(/mailto:([^"']+)/i);
    const email = normalizeEmail(emailMatch?.[1]);
    if (!name || !facultyUrl) continue;
    initial.push({
      name,
      title,
      email,
      facultyUrl,
      labUrl: facultyUrl,
      researchTopics: null,
      subfield: "Condensed Matter & Materials",
    });
  }

  // Enrich IISc faculty with their personal lab website & research interests
  await mapConcurrent(initial.slice(0, 45), 6, async (prof) => {
    const pageHtml = await fetchText(prof.facultyUrl, 7000);
    if (!pageHtml) return;
    const personalMatch = pageHtml.match(
      /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*Personal Website\s*<\/a>/i
    );
    if (personalMatch && /^https?:\/\//i.test(personalMatch[1])) {
      prof.labUrl = personalMatch[1].trim();
    }
    const resMatch = pageHtml.match(
      /<h4>\s*Research Interests\s*<\/h4>([\s\S]*?)(?:<\/div>|<h4>)/i
    );
    if (resMatch) {
      const topics = stripHtml(resMatch[1]).slice(0, 320);
      if (topics.length > 10) {
        prof.researchTopics = topics;
        prof.subfield = mapPhysicsTopicToSubfield(topics);
      }
    }
  });

  return initial;
}

async function scrapeIITM(): Promise<ParsedFaculty[]> {
  const raw = await fetchText("https://physics.iitm.ac.in/data/faculty.json");
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as Array<{
      name?: string;
      slug?: string;
      designation?: string;
      email?: string;
      homepage?: string;
      field?: string;
      areas?: string[];
      research?: string;
    }>;
    const results: ParsedFaculty[] = [];
    for (const p of list) {
      if (!p.name) continue;
      const slug = p.slug || "";
      const profileUrl = slug
        ? `https://physics.iitm.ac.in/people/facultyinfo/${slug}.html`
        : "https://physics.iitm.ac.in/people/faculty.html";
      const labUrl =
        p.homepage && /^https?:\/\//i.test(p.homepage) ? p.homepage.trim() : profileUrl;
      const topicStr = [p.field, ...(p.areas || []), stripHtml(p.research || "")]
        .filter(Boolean)
        .join("; ");
      results.push({
        name: toTitleCase(p.name),
        title: normalizeTitle(p.designation || "Professor"),
        email: normalizeEmail(p.email),
        facultyUrl: profileUrl,
        labUrl,
        researchTopics: topicStr.slice(0, 320) || null,
        subfield: mapPhysicsTopicToSubfield(topicStr),
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function scrapeIITB(): Promise<ParsedFaculty[]> {
  const pages = [
    "https://www.phy.iitb.ac.in/people",
    "https://www.phy.iitb.ac.in/people?page=1",
  ];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();

  for (const pageUrl of pages) {
    const html = await fetchText(pageUrl);
    if (!html) continue;
    const blocks = html.split('<div class="views-field views-field-field-full-name">').slice(1);
    for (const blk of blocks) {
      const nameMatch = blk.match(/<div class="field-content">([\s\S]*?)<\/div>/i);
      const desigMatch = blk.match(
        /views-field-field-designation[\s\S]*?<div class="field-content">([\s\S]*?)<\/div>/i
      );
      const emailMatch = blk.match(
        /views-field-field-email-address[\s\S]*?<div class="field-content">([\s\S]*?)<\/div>/i
      );
      const linkMatch = blk.match(
        /views-field-field-profile-page-link[\s\S]*?href=["']([^"']+)["']/i
      );

      const name = toTitleCase(stripHtml(nameMatch?.[1] || ""));
      const desig = stripHtml(desigMatch?.[1] || "");
      if (!name || !/professor|head/i.test(desig)) continue;

      const profilePath = linkMatch?.[1]?.trim();
      const profileUrl = profilePath
        ? new URL(profilePath, "https://www.phy.iitb.ac.in").href
        : "https://www.phy.iitb.ac.in/people";
      if (seen.has(name)) continue;
      seen.add(name);

      results.push({
        name,
        title: normalizeTitle(desig),
        email: normalizeEmail(stripHtml(emailMatch?.[1] || "")),
        facultyUrl: profileUrl,
        labUrl: profileUrl,
        researchTopics: null,
        subfield: "Condensed Matter & Materials",
      });
    }
  }
  return results;
}

async function scrapeIITD(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://physics.iitd.ac.in/faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const blocks = html.split('<div class="col-md-7 col-sm-6').slice(1);

  for (const blk of blocks) {
    const nameMatch = blk.match(/<h6[^>]*>([\s\S]*?)<\/h6>/i);
    const desigMatch = blk.match(/<\/h6>\s*<p>([\s\S]*?)<\/p>/i);
    const emailMatch = blk.match(/mailto:([^"']+)/i);
    const homeMatch = blk.match(
      /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*(?:<button[^>]*>)?\s*Home/i
    );
    const name = toTitleCase(stripHtml(nameMatch?.[1] || ""));
    const desig = stripHtml(desigMatch?.[1] || "");
    if (!name || !/professor/i.test(desig)) continue;

    const labUrl = homeMatch?.[1]?.trim() || "https://physics.iitd.ac.in/faculty";
    results.push({
      name,
      title: normalizeTitle(desig),
      email: normalizeEmail(emailMatch?.[1]),
      facultyUrl: labUrl,
      labUrl,
      researchTopics: null,
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

async function scrapeIITK(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.iitk.ac.in/phy/index.php/people/faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const blocks = html.split('<div class="facoverview2">').slice(1);

  for (const blk of blocks) {
    const nameMatch = blk.match(
      /<h3 class="fac-name">\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const desigMatch = blk.match(/<p class="designation2">([\s\S]*?)<\/p>/i);
    const aoiMatch = blk.match(/<div class="aoi-desc">([\s\S]*?)<\/div>/i);
    const emailHandle = blk.match(/fa-envelope[^>]*><\/i>\s*([a-zA-Z0-9._-]+)/i);

    if (!nameMatch) continue;
    const profileUrl = new URL(nameMatch[1].trim(), "https://www.iitk.ac.in").href;
    const name = toTitleCase(stripHtml(nameMatch[2]));
    const topics = stripHtml(aoiMatch?.[1] || "");
    const email = emailHandle ? `${emailHandle[1].trim()}@iitk.ac.in` : null;

    results.push({
      name,
      title: normalizeTitle(desigMatch?.[1] || "Professor"),
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

async function scrapeIITG(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.iitg.ac.in/phy/faculty.php");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const regex =
    /<a[^>]+href=["'](fac_hompage\.php\?email=([^"']+))["'][^>]*>([\s\S]*?)<\/a>[\s\S]{0,450}?((?:Assistant|Associate)?\s*Professor)/gi;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = regex.exec(html)) !== null) {
    const name = toTitleCase(stripHtml(m[3]));
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `https://www.iitg.ac.in/phy/${m[1]}`;
    const tail = html.slice(m.index, m.index + 500);
    const topicMatch = tail.match(/target="_blank">([^<]+)<\/a>/i);
    const topics = stripHtml(topicMatch?.[1] || "");
    results.push({
      name,
      title: normalizeTitle(m[4]),
      email: normalizeEmail(m[2]),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

export async function scrapeIISERPuneDept(
  deptSlug: string,
  field = "Physics",
  defaultSubfield = "Condensed Matter & Materials"
): Promise<ParsedFaculty[]> {
  const html = await fetchText(
    `https://www.iiserpune.ac.in/research/department/${deptSlug}/people/faculty/regular-faculty`
  );
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(
    `<a[^>]+href=["'](\\/research\\/department\\/${deptSlug.replace(/-/g, "\\-")}\\/people\\/faculty\\/regular-faculty\\/[^"']+)["'][^>]*>([\\s\\S]*?)<\\/a>`,
    "gi"
  );
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const inner = m[2];
    const h4Match = inner.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i);
    const pTags = [...inner.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((x) => stripHtml(x[1]))
      .filter(Boolean);
    const emailDiv = inner.match(/<div class="email">([\s\S]*?)<\/div>/i);
    const rawText = stripHtml(inner);
    if (!rawText || rawText.length < 4) continue;
    const emailMatch = stripHtml(emailDiv?.[1] || rawText).match(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/
    );
    const rankCandidate =
      pTags.find((p) => /professor|chair|head/i.test(p)) ||
      rawText.match(/(Associate Professor|Assistant Professor|Professor Emeritus|Professor)/i)?.[0] ||
      "Professor";
    const topics =
      pTags
        .filter((p) => p !== rankCandidate && !/@/.test(p))
        .join("; ")
        .slice(0, 320) || null;
    const cleanNameSource = h4Match
      ? stripHtml(h4Match[1])
      : rawText
          .replace(emailMatch?.[0] || "", "")
          .replace(rankCandidate, "");
    const name = toTitleCase(cleanNameSource.trim());
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `https://www.iiserpune.ac.in${m[1]}`;
    results.push({
      name,
      title: normalizeTitle(rankCandidate),
      email: normalizeEmail(emailMatch?.[0]),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics,
      subfield: field === "Physics" && topics ? mapPhysicsTopicToSubfield(topics) : defaultSubfield,
      field,
    });
  }
  return results;
}

async function scrapeIISERPune(): Promise<ParsedFaculty[]> {
  return scrapeIISERPuneDept("physics", "Physics", "Condensed Matter & Materials");
}

async function scrapeIISERKolkata(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://physics.iiserkol.ac.in/faculty.php");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const cards = html.split('<div class="panel panel-uoe">').slice(1);
  const seen = new Set<string>();
  for (const card of cards) {
    const linkMatch = card.match(
      /<a[^>]+href=["'](fac_hom[e]?page\.php\?did=[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const nameMatch = card.match(/<strong>\s*<font[^>]*>([\s\S]*?)<\/font>\s*<\/strong>/i);
    const profMatch = card.match(/((?:Associate|Assistant)?\s*Professor)/i);
    const emailMatch = card.match(/envelope[^>]*><\/span>\s*([^<\n]+?iiserkol\.ac\.in)/i);
    if (!linkMatch) continue;
    const rawName = stripHtml(nameMatch?.[1] || linkMatch[2] || "");
    const name = toTitleCase(rawName.replace(/^(?:Prof\.|Dr\.?)\s*/i, ""));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `https://physics.iiserkol.ac.in/${linkMatch[1].trim()}`;
    const topics = [...card.matchAll(/<a[^>]+target=["']_blank["'][^>]*>([^<]+)<\/a>/gi)]
      .map((x) => stripHtml(x[1]))
      .filter((t) => t.length > 2)
      .join("; ");
    results.push({
      name,
      title: normalizeTitle(profMatch?.[1] || "Professor"),
      email: normalizeEmail(stripHtml(emailMatch?.[1] || "")),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

async function scrapeNISER(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.niser.ac.in/sps/faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const cards = html.split('<div class="card-body').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=['"]([^'"]*\/profile\/[^'"]+)['"][^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.niser.ac.in").href;
    const desigMatch = card.match(/bi-tags[^>]*><\/i>\s*([^<\n]+)/i);
    const emailUser = card.match(/<font[^>]*>([^<]+)<\/font>\s*<i[^>]*bi-at/i);
    const email = emailUser ? `${emailUser[1].trim()}@niser.ac.in` : null;
    results.push({
      name,
      title: normalizeTitle(desigMatch?.[1] || "Professor"),
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "High Energy & Particle Physics",
    });
  }
  return results;
}

async function scrapeNITT(): Promise<ParsedFaculty[]> {
  const html = await fetchText(
    "https://www.nitt.edu/home/academics/departments/physics/faculty/"
  );
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const cards = html.split('<div class="faccontent">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]).replace(/^Dr\.?\s*/i, ""));
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.nitt.edu").href;
    const topicMatch = card.match(/<\/h1>\s*<p>([\s\S]*?)<\/p>/i);
    const emailMatch = card.match(/Email:\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,})/i);
    const topics = stripHtml(topicMatch?.[1] || "");
    results.push({
      name,
      title: "Professor",
      email: normalizeEmail(emailMatch?.[1]),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

async function scrapeNITR(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.nitrkl.ac.in/PH/Faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const cards = html.split('<div class="card-body">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(
      /<h5>\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<small>([\s\S]*?)<\/small>/i
    );
    if (!linkMatch) continue;
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.nitrkl.ac.in").href;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    const title = normalizeTitle(linkMatch[3]);
    results.push({
      name,
      title,
      email: null,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

async function scrapeNITK(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://physics.nitk.ac.in/people");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const rows = html.split('<li class="views-row').slice(1);
  for (const row of rows) {
    const linkMatch = row.match(
      /views-field-title[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const desigMatch = row.match(
      /views-field-field-job-title[\s\S]*?<div class="field-content">([\s\S]*?)<\/div>/i
    );
    if (!linkMatch) continue;
    const profileUrl = new URL(linkMatch[1].trim(), "https://physics.nitk.ac.in").href;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    const desig = stripHtml(desigMatch?.[1] || "");
    if (!name || !/professor/i.test(desig)) continue;
    results.push({
      name,
      title: normalizeTitle(desig),
      email: null,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

async function scrapeRRI(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.rri.res.in/people/faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const cards = html.split('<div class="card-body">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(
      /<a[^>]+href=["']([^"']+)["'][^>]*>\s*<div[^>]*>([\s\S]*?)<\/div>\s*<\/a>/i
    );
    const textMatch = card.match(/<p class="card-text">([\s\S]*?)<\/p>/i);
    if (!linkMatch) continue;
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.rri.res.in").href;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    const parts = (textMatch?.[1] || "")
      .split(/<br\s*\/?>/i)
      .map((s) => stripHtml(s))
      .filter(Boolean);
    const title = normalizeTitle(parts[0] || "Professor");
    const topics = parts.slice(1).join("; ");
    results.push({
      name,
      title,
      email: null,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

export async function scrapeIITRDept(
  deptSegment: string,
  field = "Physics",
  defaultSubfield = "Condensed Matter & Materials"
): Promise<ParsedFaculty[]> {
  const pageUrl = `https://iitr.ac.in/Departments/${encodeURIComponent(deptSegment)}/People/Faculty/index.html`;
  const html = await fetchText(pageUrl);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="ui faculty-card">').slice(1);
  for (const card of cards) {
    const nameMatch = card.match(/<div class="name">\s*<div[^>]*>([\s\S]*?)<\/div>/i);
    const desigMatch = card.match(/<div class="designation">\s*<div[^>]*>([\s\S]*?)<\/div>/i);
    const descMatch = card.match(/<div class="ui description">([\s\S]*?)<\/div>/i);
    const emailMatch = card.match(/([a-zA-Z0-9._%+-]+\s*(?:\[at\]|@)\s*[a-zA-Z0-9.-]+\.[a-z]{2,})/i);
    const webMatch = card.match(/href=["'](https?:\/\/(?![^"']*channeli)[^"']+)["']/i);
    const name = toTitleCase(stripHtml(nameMatch?.[1] || ""));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const topics = stripHtml(descMatch?.[1] || "").slice(0, 320);
    const email = normalizeEmail(emailMatch?.[1] || "");
    const anchor = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const directUrl = webMatch?.[1]?.trim() || `${pageUrl}#${anchor}`;
    results.push({
      name,
      title: normalizeTitle(desigMatch?.[1] || "Professor"),
      email,
      facultyUrl: directUrl,
      labUrl: directUrl,
      researchTopics: topics || null,
      subfield: field === "Physics" ? mapPhysicsTopicToSubfield(topics) : defaultSubfield,
      field,
    });
  }
  return results;
}

export async function scrapeIITBHUDept(
  deptSlug: string,
  field = "Physics",
  defaultSubfield = "Condensed Matter & Materials"
): Promise<ParsedFaculty[]> {
  const html = await fetchText(`https://www.iitbhu.ac.in/dept/${deptSlug}/faculty`);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(
    `<a[^>]+href=["'](\\/dept\\/${deptSlug}\\/people\\/[^"']+)["'][^>]*>([\\s\\S]*?)<\\/a>([\\s\\S]{0,650})`,
    "gi"
  );
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const rawName = stripHtml(m[2]).replace(/^(?:Prof\.|Dr\.?)\s*/i, "");
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || /faculty|staff|people|office/i.test(name) || seen.has(name)) {
      continue;
    }
    const tail = m[3];
    const desigMatch = tail.match(/<small[^>]*>([\s\S]*?)<\/small>/i);
    const emailMatch = tail.match(/mailto:([^"']+)/i);
    const desig = stripHtml(desigMatch?.[1] || "");
    if (!/professor|head|lecturer|reader/i.test(desig) && !emailMatch) continue;
    seen.add(name);
    const profileUrl = `https://www.iitbhu.ac.in${m[1].trim()}`;
    results.push({
      name,
      title: normalizeTitle(desig || "Professor"),
      email: normalizeEmail(emailMatch?.[1]),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: defaultSubfield,
      field,
    });
  }
  return results;
}

export async function scrapeIISERTVMDept(
  deptSlug: string,
  field = "Physics",
  defaultSubfield = "Condensed Matter & Materials"
): Promise<ParsedFaculty[]> {
  const html = await fetchText(`https://www.iisertvm.ac.in/faculty/${deptSlug}`);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const blocks = html.split('<div class="faculty_name">').slice(1);
  for (const blk of blocks) {
    const linkMatch = blk.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const desigMatch = blk.match(/<div class="faculty_designation">([\s\S]*?)<\/div>/i);
    const encMailMatch = blk.match(/<span class="encoded_email">([^<]+)<\/span>/i);
    const areaMatch = blk.match(/faculty_research_area_title<\/div>\s*<p>([\s\S]*?)<\/p>/i);
    const areaAlt = blk.match(/faculty_research_area[\s\S]*?<p>([\s\S]*?)<\/p>/i);
    if (!linkMatch) continue;
    const rawName = stripHtml(linkMatch[2]).replace(/^(?:Dr\.?|Prof\.?)\s*/i, "");
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    let email: string | null = null;
    if (encMailMatch?.[1]) {
      try {
        const decoded = Buffer.from(encMailMatch[1].trim(), "base64").toString("utf8");
        email = normalizeEmail(decoded);
      } catch {
        email = null;
      }
    }
    const topics = stripHtml(areaMatch?.[1] || areaAlt?.[1] || "").slice(0, 320);
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.iisertvm.ac.in").href;
    results.push({
      name,
      title: normalizeTitle(desigMatch?.[1] || "Professor"),
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: field === "Physics" ? mapPhysicsTopicToSubfield(topics) : defaultSubfield,
      field,
    });
  }
  return results;
}

export async function scrapeIISERMohaliAll(): Promise<
  Array<ParsedFaculty & { deptCode: string }>
> {
  const html = await fetchText("https://www.iisermohali.ac.in/people", 20000, 2);
  if (!html) return [];
  const results: Array<ParsedFaculty & { deptCode: string }> = [];
  const seen = new Set<string>();
  const rowRegex =
    /<tr>\s*<td[^>]*>\s*<a[^>]+href=["'](\/faculty\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/gi;
  let m: RegExpExecArray | null;
  while ((m = rowRegex.exec(html)) !== null) {
    const profileUrl = `https://www.iisermohali.ac.in${m[1].trim()}`;
    const name = toTitleCase(stripHtml(m[2]));
    const deptCode = stripHtml(m[3]).toUpperCase();
    const title = normalizeTitle(stripHtml(m[4]));
    const emailUser = stripHtml(m[5]).replace(/\s+/g, "");
    if (!name || !deptCode || seen.has(`${deptCode}:${name}`)) continue;
    seen.add(`${deptCode}:${name}`);
    const email =
      emailUser && /^[a-z0-9._-]+$/i.test(emailUser)
        ? `${emailUser}@iisermohali.ac.in`
        : null;
    const deptMap: Record<string, { field: string; subfield: string }> = {
      DPS: { field: "Physics", subfield: "Condensed Matter & Materials" },
      DBS: { field: "Biology & Life Sciences", subfield: "Molecular & Cell Biology" },
      DCS: { field: "Chemistry", subfield: "Organic & Medicinal Chemistry" },
      DMS: { field: "Mathematics", subfield: "Pure Mathematics & Algebra" },
      EES: {
        field: "Earth & Climate Science",
        subfield: "Climate Modeling & Atmospheric Science",
      },
    };
    const meta = deptMap[deptCode];
    if (!meta) continue;
    results.push({
      deptCode,
      name,
      title,
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: meta.subfield,
      field: meta.field,
    });
  }
  return results;
}

async function scrapeTIFR(): Promise<ParsedFaculty[]> {
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();

  // 1. Department of Theoretical Physics (DTP)
  const dtpHtml = await fetchText("https://theory.tifr.res.in/people/faculty/");
  if (dtpHtml) {
    const cards = dtpHtml.split('<div class="xcard">').slice(1);
    for (const card of cards) {
      const linkMatch = card.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      const titleMatch = card.match(/<p>([\s\S]*?)<\/p>/i);
      if (!linkMatch) continue;
      const name = toTitleCase(stripHtml(linkMatch[2]));
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const profileUrl = new URL(
        linkMatch[1].trim(),
        "https://theory.tifr.res.in/people/faculty/"
      ).href;
      results.push({
        name,
        title: normalizeTitle(titleMatch?.[1] || "Professor"),
        email: null,
        facultyUrl: profileUrl,
        labUrl: profileUrl,
        researchTopics: "Theoretical High Energy, Gravity, String Theory & Condensed Matter",
        subfield: "High Energy & Particle Physics",
      });
    }
  }

  // 2. Department of Condensed Matter Physics & Materials Science (DCMPMS)
  const dcmpHtml = await fetchText("https://www.tifr.res.in/~dcmpms/facultymembers.php");
  if (dcmpHtml) {
    const rows = dcmpHtml.split("<tr>").slice(1);
    for (const row of rows) {
      const nameMatch = row.match(/<strong>([\s\S]*?)<\/strong>/i);
      const topicMatch = row.match(/<em>([\s\S]*?)<\/em>/i);
      const emailMatch = row.match(/Email\s*:\s*([^<\n]+)/i);
      const linkMatch = row.match(/<a[^>]+href=["']([^"']+\.php[^"']*)["'][^>]*>Read more/i);
      if (!nameMatch) continue;
      const name = toTitleCase(stripHtml(nameMatch[1]));
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const topics = stripHtml(topicMatch?.[1] || "");
      const profileUrl = linkMatch?.[1]
        ? new URL(linkMatch[1].trim(), "https://www.tifr.res.in/~dcmpms/").href
        : "https://www.tifr.res.in/~dcmpms/facultymembers.php";
      results.push({
        name,
        title: "Professor",
        email: normalizeEmail(stripHtml(emailMatch?.[1] || "")),
        facultyUrl: profileUrl,
        labUrl: profileUrl,
        researchTopics: topics || null,
        subfield: mapPhysicsTopicToSubfield(topics),
      });
    }
  }

  // 3. Department of Nuclear & Atomic Physics (DNAP)
  const dnapHtml = await fetchText("https://www.tifr.res.in/~dnap/faculty-members.html");
  if (dnapHtml) {
    const cards = dnapHtml.split('<div class="member-content">').slice(1);
    for (const card of cards) {
      const nameMatch = card.match(/<h2>([\s\S]*?)<\/h2>/i);
      const subMatch = card.match(/<p class="subtitle">([\s\S]*?)<\/p>/i);
      const emailMatch = card.match(/mailto:([^"']+)/i);
      const webMatch = card.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>/i);
      if (!nameMatch) continue;
      const name = toTitleCase(stripHtml(nameMatch[1]));
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const topics = stripHtml(subMatch?.[1] || "");
      const labUrl =
        webMatch?.[1]?.trim() || "https://www.tifr.res.in/~dnap/faculty-members.html";
      results.push({
        name,
        title: "Professor",
        email: normalizeEmail(emailMatch?.[1]),
        facultyUrl: labUrl,
        labUrl,
        researchTopics: topics || null,
        subfield: topics ? mapPhysicsTopicToSubfield(topics) : "Nuclear & Hadronic Physics",
      });
    }
  }

  return results;
}

async function scrapeIUCAA(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.iucaa.in/en/people/people-faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const rows = html.split("<tr>").slice(1);
  for (const row of rows) {
    const boldMatch = row.match(/<span class="name-bold">([\s\S]*?)<\/span>/i);
    if (!boldMatch) continue;
    const linkMatch = boldMatch[1].match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const name = toTitleCase(stripHtml(linkMatch ? linkMatch[2] : boldMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const posMatch = row.match(/<span class="position-italic">([\s\S]*?)<\/span>/gi);
    const rankText = posMatch ? stripHtml(posMatch[0]) : "Professor";
    const emailUser = posMatch && posMatch[1] ? stripHtml(posMatch[1]).replace(/\s+/g, "") : "";
    const email =
      emailUser && /^[a-z0-9._-]+$/i.test(emailUser) ? `${emailUser}@iucaa.in` : null;
    const personalUrl = linkMatch
      ? new URL(linkMatch[1].trim(), "https://www.iucaa.in").href
      : "https://www.iucaa.in/en/people/people-faculty";
    results.push({
      name,
      title: normalizeTitle(rankText),
      email,
      facultyUrl: personalUrl,
      labUrl: personalUrl,
      researchTopics: "Astronomy, Astrophysics & Cosmology",
      subfield: "Astrophysics & Cosmology",
    });
  }
  return results;
}

export function upsertIndiaFacultyBatch(
  defaultField: string,
  batches: Array<{ inst: InstituteSpec; list: ParsedFaculty[] }>,
  idPrefix = "in-phys"
): { professorsAdded: number; institutesScraped: number } {
  const db = getDb();
  const now = new Date().toISOString();
  let professorsAdded = 0;
  let institutesScraped = 0;

  const upsertInstitution = db.prepare(`
    INSERT INTO institutions (
      id, inspire_id, ror_id, name, short_name, country, country_code,
      city, website_url, latitude, longitude, papers_count, created_at, updated_at
    ) VALUES (?, NULL, NULL, ?, NULL, 'India', 'IN', ?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      website_url = excluded.website_url,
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
    ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, 'India', 'IN', ?, NULL, NULL, NULL, ?, ?, ?, ?, 0, 0, ?, ?, 'active', ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      primary_field = excluded.primary_field,
      subfields = excluded.subfields,
      institution_id = excluded.institution_id,
      institution_name = excluded.institution_name,
      city = excluded.city,
      email = COALESCE(excluded.email, scientists.email),
      homepage_url = excluded.homepage_url,
      lab_url = excluded.lab_url,
      research_summary = excluded.research_summary,
      updated_at = excluded.updated_at
  `);

  const insertUpdate = db.prepare(`
    INSERT OR IGNORE INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
    VALUES (?, ?, ?, 'profile_verified', ?, ?)
  `);

  for (const { inst, list } of batches) {
    if (list.length === 0) continue;
    institutesScraped++;

    upsertInstitution.run(
      inst.id,
      inst.name,
      inst.city,
      inst.website,
      inst.lat ?? COUNTRY_CENTROIDS.IN.lat,
      inst.lng ?? COUNTRY_CENTROIDS.IN.lng,
      now,
      now
    );

    for (const prof of list) {
      const field = prof.field || defaultField;
      const slug = crypto
        .createHash("sha1")
        .update(`${inst.id}:${field}:${prof.name.toLowerCase()}`)
        .digest("hex")
        .slice(0, 12);
      const sciId = `${idPrefix}:${slug}`;
      const bestUrl = prof.labUrl || prof.facultyUrl;
      const summary = prof.researchTopics
        ? `${prof.title} in ${field} at ${inst.name} (${inst.city}). Research: ${prof.researchTopics}`
        : `${prof.title} in ${prof.subfield} (${field}) at ${inst.name} (${inst.city}).`;

      upsertProfessor.run(
        sciId,
        prof.name,
        prof.title,
        field,
        JSON.stringify([prof.subfield]),
        inst.id,
        inst.name,
        inst.city,
        prof.email,
        prof.facultyUrl,
        bestUrl,
        summary,
        now,
        now,
        crypto.createHash("sha1").update(bestUrl).digest("hex").slice(0, 16),
        "india-dept-directory",
        now,
        now
      );
      professorsAdded++;

      insertUpdate.run(
        `upd_${idPrefix}_${slug}`,
        sciId,
        bestUrl,
        `Indexed ${prof.title} ${prof.name} (${inst.name} · ${field}) faculty/lab webpage.`,
        now
      );
    }
  }

  return { professorsAdded, institutesScraped };
}

export async function scrapeNITCDept(
  deptSlug: string,
  field = "Physics",
  defaultSubfield = "Condensed Matter & Materials"
): Promise<ParsedFaculty[]> {
  const html = await fetchText(
    `https://nitc.ac.in/department/${deptSlug}/faculty-and-staff/faculty`,
    18000,
    1
  );
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const boxes = html.split('<div class="xc-faculty-box">').slice(1);
  for (const box of boxes) {
    const linkMatch = box.match(/<a[^>]+href=["']([^"']+\/faculty\/[^"']+)["']/i);
    const nameMatch = box.match(/<h6 class="faculty-name">([\s\S]*?)<\/h6>/i);
    const posMatch = box.match(/<p class="faculty-position">([\s\S]*?)<\/p>/i);
    const emailMatch = box.match(/mailto:([^"']+)/i);
    if (!nameMatch) continue;
    const rawName = stripHtml(nameMatch[1]).replace(/^(?:Prof\.|Dr\.?)\s*/i, "");
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = linkMatch?.[1]
      ? new URL(linkMatch[1].trim(), "https://nitc.ac.in").href
      : `https://nitc.ac.in/department/${deptSlug}/faculty-and-staff/faculty`;
    results.push({
      name,
      title: normalizeTitle(posMatch?.[1] || "Professor"),
      email: normalizeEmail(emailMatch?.[1]),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: defaultSubfield,
      field,
    });
  }
  return results;
}

async function scrapeSNBNCBS(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.bose.res.in/people/faculty/", 18000, 1);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const rows = html.split(/<tr[^>]*>/i).slice(1);
  for (const row of rows) {
    const linkMatch = row.match(
      /<a[^>]+href=["'](faculty\/profile\.jsp\?n=[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    if (!linkMatch) continue;
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) =>
      stripHtml(x[1])
    );
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const title = normalizeTitle(tds[2] || "Professor");
    const topics = [tds[3], tds[4]].filter(Boolean).join("; ");
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.bose.res.in/").href;
    results.push({
      name,
      title,
      email: null,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

async function scrapeICTS(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.icts.res.in/people/faculty", 18000, 1);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const blocks = html.split('<div class="teaser-space people-name">').slice(1);
  for (const blk of blocks) {
    const linkMatch = blk.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const resMatch = blk.match(/<div class="teaser-space people-research">([\s\S]*?)<\/div>/i);
    const emailMatch = blk.match(/fa-envelope[^>]*><\/i>\s*(?:&nbsp;|\s)*([a-zA-Z0-9._-]+)\s*(?:&nbsp;|\s)*<img[^>]*eat\.gif/i);
    if (!linkMatch) continue;
    const name = toTitleCase(
      stripHtml(linkMatch[2]).replace(/\s*\([^)]*\/[^)]*\)\s*/g, "").trim()
    );
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const topics = stripHtml(resMatch?.[1] || "");
    const profileUrl = new URL(linkMatch[1].trim(), "https://www.icts.res.in").href;
    const email = emailMatch?.[1] ? normalizeEmail(`${emailMatch[1]}@icts.res.in`) : null;
    results.push({
      name,
      title: "Professor",
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

async function scrapeIOP(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.iopb.res.in/faculty/", 18000, 1);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="faculty-name">').slice(1);
  for (const card of cards) {
    const nameMatch = card.match(/<h5>([\s\S]*?)<\/h5>/i);
    const desigMatch = card.match(/<p class="desgn">([\s\S]*?)<\/p>/i);
    const emailMatch = card.match(/([a-zA-Z0-9._%+-]+@iopb\.res\.in)/i);
    if (!nameMatch) continue;
    const rawName = stripHtml(nameMatch[1]).replace(/^(?:Prof\.|Dr\.?)\s*/i, "");
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || /dean|director|office/i.test(name) || seen.has(name)) {
      continue;
    }
    const email = normalizeEmail(emailMatch?.[1] || "");
    if (email && /^(dean|director|office)/i.test(email)) continue;
    seen.add(name);
    const anchor = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const profileUrl = `https://www.iopb.res.in/faculty/#${anchor}`;
    results.push({
      name,
      title: normalizeTitle(desigMatch?.[1] || "Professor"),
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "High Energy & Particle Physics",
    });
  }
  return results;
}

const SNAPSHOT_FILE = path.join(process.cwd(), "data", "india-faculty-snapshot.json");

type SnapshotMap = Record<
  string,
  { inst: InstituteSpec; list: ParsedFaculty[] }
>;

export function readIndiaSnapshot(): SnapshotMap {
  try {
    if (!fs.existsSync(SNAPSHOT_FILE)) return {};
    const raw = fs.readFileSync(SNAPSHOT_FILE, "utf8");
    return JSON.parse(raw) as SnapshotMap;
  } catch {
    return {};
  }
}

export function mergeAndSaveIndiaSnapshot(
  keyPrefix: string,
  batches: Array<{ inst: InstituteSpec; list: ParsedFaculty[] }>
): Array<{ inst: InstituteSpec; list: ParsedFaculty[] }> {
  const snapshot = readIndiaSnapshot();
  let dirty = false;
  const merged: Array<{ inst: InstituteSpec; list: ParsedFaculty[] }> = [];

  for (const batch of batches) {
    const fieldTag = batch.list[0]?.field || keyPrefix;
    const snapKey = `${keyPrefix}:${batch.inst.id}:${fieldTag}`;
    const cleanedList = batch.list.map((p) => {
      const safeFac = isDirectFacultyOrLabUrl(p.facultyUrl)
        ? p.facultyUrl
        : `${batch.inst.website.replace(/\/+$/, "")}/faculty`;
      const safeLab =
        p.labUrl && isDirectFacultyOrLabUrl(p.labUrl) ? p.labUrl : safeFac;
      return { ...p, facultyUrl: safeFac, labUrl: safeLab };
    });

    if (cleanedList.length > 0) {
      snapshot[snapKey] = { inst: batch.inst, list: cleanedList };
      dirty = true;
      merged.push({ inst: batch.inst, list: cleanedList });
    } else {
      // Fallback: find any cached snapshot matching prefix + institute id
      const fallbackKeys = Object.keys(snapshot).filter((k) =>
        k.startsWith(`${keyPrefix}:${batch.inst.id}:`)
      );
      if (fallbackKeys.length > 0) {
        for (const fk of fallbackKeys) {
          merged.push(snapshot[fk]);
        }
      }
    }
  }

  // Also restore any snapshot entries whose institute wasn't in this batch
  if (dirty && !process.env.CI) {
    try {
      fs.mkdirSync(path.dirname(SNAPSHOT_FILE), { recursive: true });
      fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot, null, 2));
    } catch {
      // ignore read-only FS
    }
  }

  return merged;
}

async function scrapeIITMandi(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://sps.iitmandi.ac.in/faculty.php", 16000, 1);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="card-block px-2">').slice(1);
  for (const card of cards) {
    const nameMatch = card.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i);
    const rankMatch = card.match(/fa-user[^>]*><\/span>\s*([^<]+)/i);
    const mailMatch = card.match(/mailto:\s*([^"'\s>]+)/i);
    const areaMatch = card.match(/Research Areas\s*:\s*<\/b>([\s\S]*?)<\/p>/i);
    const personalMatch = card.match(
      /<a[^>]+href=["']?(https?:\/\/[^"'\s>]+)["']?[^>]*>[^<]*Personal/i
    );
    const profileMatch = card.match(/href=["'](faculty_personal\.php\?id=[^"']+)["']/i);
    if (!nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = profileMatch
      ? `https://sps.iitmandi.ac.in/${profileMatch[1].trim()}`
      : "https://sps.iitmandi.ac.in/faculty.php";
    const labUrl = personalMatch?.[1]?.trim() || facUrl;
    const topics = stripHtml(areaMatch?.[1] || "").slice(0, 300);
    results.push({
      name,
      title: normalizeTitle(rankMatch?.[1] || "Professor"),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl,
      researchTopics: topics || null,
      subfield: mapPhysicsTopicToSubfield(topics),
    });
  }
  return results;
}

async function scrapeIISERBPR(): Promise<ParsedFaculty[]> {
  const html = await fetchText(
    "https://www.iiserbpr.ac.in/people/faculty/physics",
    16000,
    1
  );
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="card boxsections">').slice(1);
  for (const card of cards) {
    const nameMatch = card.match(/<div class="offcheading">([\s\S]*?)<\/div>/i);
    const linkMatch = card.match(/<a[^>]+href=["'](https?:\/\/www\.iiserbpr\.ac\.in\/people\/profile\/[^"']+)["']/i);
    const mailMatch = card.match(/([a-zA-Z0-9._%+-]+\s*(?:\[at\]|@)\s*iiserbpr\.ac\.in)/i);
    if (!nameMatch || !linkMatch) continue;
    const rawName = stripHtml(nameMatch[1]).replace(/^(?:Dr\.?|Prof\.?)\s*/i, "");
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = linkMatch[1].trim();
    results.push({
      name,
      title: "Professor",
      email: normalizeEmail(mailMatch?.[1] || ""),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

export async function syncIndianPhysicsFaculty(): Promise<{
  professorsAdded: number;
  institutesScraped: number;
}> {
  const scrapers: Array<[InstituteSpec, () => Promise<ParsedFaculty[]>]> = [
    [INSTITUTES.iisc, scrapeIISc],
    [INSTITUTES.iitm, scrapeIITM],
    [INSTITUTES.iitb, scrapeIITB],
    [INSTITUTES.iitd, scrapeIITD],
    [INSTITUTES.iitk, scrapeIITK],
    [INSTITUTES.iitg, scrapeIITG],
    [INSTITUTES.iitr, () => scrapeIITRDept("Physics Department", "Physics")],
    [INSTITUTES.iitbhu, () => scrapeIITBHUDept("phy", "Physics")],
    [INSTITUTES.iitmandi, scrapeIITMandi],
    [INSTITUTES.iiserp, scrapeIISERPune],
    [INSTITUTES.iiserk, scrapeIISERKolkata],
    [
      INSTITUTES.iiserm,
      async () =>
        (await scrapeIISERMohaliAll()).filter((p) => p.deptCode === "DPS"),
    ],
    [INSTITUTES.iisertvm, () => scrapeIISERTVMDept("physics", "Physics")],
    [INSTITUTES.iiserbpr, scrapeIISERBPR],
    [INSTITUTES.niser, scrapeNISER],
    [INSTITUTES.nitt, scrapeNITT],
    [INSTITUTES.nitr, scrapeNITR],
    [INSTITUTES.nitk, scrapeNITK],
    [INSTITUTES.nitc, () => scrapeNITCDept("physics", "Physics")],
    [INSTITUTES.rri, scrapeRRI],
    [INSTITUTES.tifr, scrapeTIFR],
    [INSTITUTES.iucaa, scrapeIUCAA],
    [INSTITUTES.snbncbs, scrapeSNBNCBS],
    [INSTITUTES.icts, scrapeICTS],
    [INSTITUTES.iop, scrapeIOP],
  ];

  const rawResults = await mapConcurrent(scrapers, 5, async ([inst, fn]) => {
    const list = await fn();
    return { inst, list };
  });

  const merged = mergeAndSaveIndiaSnapshot("phys", rawResults);
  return upsertIndiaFacultyBatch("Physics", merged, "in-phys");
}
