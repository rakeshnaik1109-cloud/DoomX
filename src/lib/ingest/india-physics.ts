import crypto from "node:crypto";
import dns from "node:dns";
import { getDb } from "../db";
import { COUNTRY_CENTROIDS, stripHtml } from "../physics-taxonomy";

dns.setDefaultResultOrder("ipv4first");

interface ParsedFaculty {
  name: string;
  title: string;
  email: string | null;
  facultyUrl: string;
  labUrl: string | null;
  researchTopics: string | null;
  subfield: string;
}

interface InstituteSpec {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  website: string;
}

const INSTITUTES: Record<string, InstituteSpec> = {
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
};

function mapPhysicsTopicToSubfield(text: string): string {
  const lower = text.toLowerCase();
  if (/quantum comput|quantum information|qubit|entanglement/i.test(lower)) {
    return "Quantum Information & Computing";
  }
  if (/astro|cosmol|galax|solar|exoplanet|radio astronomy/i.test(lower)) {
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
  if (/nuclear|hadron|heavy ion/i.test(lower)) {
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

function toTitleCase(name: string): string {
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

function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\s*\[\s*at\s*\]\s*/gi, "@")
    .replace(/\s+AT\s+/g, "@")
    .replace(/\s*\[\s*dot\s*\]\s*/gi, ".")
    .replace(/\s+DOT\s+/g, ".")
    .replace(/\s+/g, "")
    .trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned) ? cleaned : null;
}

function normalizeTitle(raw: string | null | undefined): string {
  const t = stripHtml(raw || "").trim();
  if (/associate\s+prof/i.test(t)) return "Associate Professor";
  if (/assistant\s+prof/i.test(t)) return "Assistant Professor";
  if (/senior\s+prof/i.test(t)) return "Senior Professor";
  if (/chair\s+prof|honorary\s+prof|emeritus/i.test(t)) return t;
  if (/professor/i.test(t)) return "Professor";
  return t || "Professor";
}

async function fetchText(url: string, timeoutMs = 12000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; DoomX-Academia/0.4)",
        Accept: "text/html,application/json,*/*;q=0.8",
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function mapConcurrent<T, R>(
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

async function scrapeIISERPune(): Promise<ParsedFaculty[]> {
  const html = await fetchText(
    "https://www.iiserpune.ac.in/research/department/physics/people/faculty/regular-faculty"
  );
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const regex =
    /<a[^>]+href=["'](\/research\/department\/physics\/people\/faculty\/regular-faculty\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const rawText = stripHtml(m[2]);
    if (!rawText || rawText.length < 4) continue;
    const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/);
    const desigMatch = rawText.match(
      /(Associate Professor|Assistant Professor|Professor Emeritus|Professor)/i
    );
    const name = toTitleCase(
      rawText
        .replace(emailMatch?.[0] || "", "")
        .replace(desigMatch?.[0] || "", "")
        .trim()
    );
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `https://www.iiserpune.ac.in${m[1]}`;
    results.push({
      name,
      title: normalizeTitle(desigMatch?.[1] || "Professor"),
      email: normalizeEmail(emailMatch?.[0]),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

async function scrapeIISERKolkata(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://physics.iiserkol.ac.in/faculty.php");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const regex =
    /<a[^>]+href=["'](fac_homepage\.php\?did=[^"']+)["'][^>]*>([\s\S]*?)<\/a>[\s\S]{0,300}?((?:Associate|Assistant)?\s*Professor)/gi;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = regex.exec(html)) !== null) {
    const name = toTitleCase(stripHtml(m[2]));
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `https://physics.iiserkol.ac.in/${m[1]}`;
    const tail = html.slice(m.index, m.index + 500);
    const topics = [...tail.matchAll(/target="_blank">([^<]+)<\/a>/gi)]
      .map((x) => stripHtml(x[1]))
      .join("; ");
    results.push({
      name,
      title: normalizeTitle(m[3]),
      email: null,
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

export async function syncIndianPhysicsFaculty(): Promise<{
  professorsAdded: number;
  institutesScraped: number;
}> {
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
    ) VALUES (?, ?, ?, 'Physics', ?, '[]', ?, ?, 'India', 'IN', ?, NULL, NULL, NULL, ?, ?, ?, ?, 0, 0, ?, ?, 'active', ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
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

  const scrapers: Array<[InstituteSpec, () => Promise<ParsedFaculty[]>]> = [
    [INSTITUTES.iisc, scrapeIISc],
    [INSTITUTES.iitm, scrapeIITM],
    [INSTITUTES.iitb, scrapeIITB],
    [INSTITUTES.iitd, scrapeIITD],
    [INSTITUTES.iitk, scrapeIITK],
    [INSTITUTES.iitg, scrapeIITG],
    [INSTITUTES.iiserp, scrapeIISERPune],
    [INSTITUTES.iiserk, scrapeIISERKolkata],
    [INSTITUTES.niser, scrapeNISER],
    [INSTITUTES.nitt, scrapeNITT],
    [INSTITUTES.nitr, scrapeNITR],
    [INSTITUTES.nitk, scrapeNITK],
    [INSTITUTES.rri, scrapeRRI],
  ];

  const results = await mapConcurrent(scrapers, 4, async ([inst, fn]) => {
    const list = await fn();
    return { inst, list };
  });

  for (const { inst, list } of results) {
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
      const slug = crypto
        .createHash("sha1")
        .update(`${inst.id}:${prof.name.toLowerCase()}`)
        .digest("hex")
        .slice(0, 12);
      const sciId = `in-phys:${slug}`;
      const bestUrl = prof.labUrl || prof.facultyUrl;
      const summary = prof.researchTopics
        ? `${prof.title} at ${inst.name} (${inst.city}). Research: ${prof.researchTopics}`
        : `${prof.title} in ${prof.subfield} at Department of Physics, ${inst.name} (${inst.city}).`;

      upsertProfessor.run(
        sciId,
        prof.name,
        prof.title,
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
        `upd_in_${slug}`,
        sciId,
        bestUrl,
        `Indexed ${prof.title} ${prof.name} (${inst.name}) faculty/lab webpage.`,
        now
      );
    }
  }

  return { professorsAdded, institutesScraped };
}
