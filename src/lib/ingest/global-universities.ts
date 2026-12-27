import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../db";
import {
  COUNTRY_CENTROIDS,
  isDirectFacultyOrLabUrl,
  stripHtml,
} from "../physics-taxonomy";
import {
  fetchText,
  mapConcurrent,
  normalizeEmail,
  normalizeTitle,
  toTitleCase,
} from "./india-physics";

interface GlobalInstituteSpec {
  id: string;
  name: string;
  city: string;
  country: string;
  country_code: string;
  lat: number;
  lng: number;
  website: string;
}

interface GlobalFacultyRecord {
  name: string;
  title: string;
  email: string | null;
  facultyUrl: string;
  labUrl: string;
  researchTopics: string | null;
  field: string;
  subfield: string;
}

const GLOBAL_INSTITUTES: Record<string, GlobalInstituteSpec> = {
  stanford: {
    id: "us:stanford",
    name: "Stanford University",
    city: "Stanford",
    country: "United States",
    country_code: "US",
    lat: 37.4275,
    lng: -122.1697,
    website: "https://physics.stanford.edu",
  },
  harvard: {
    id: "us:harvard",
    name: "Harvard University",
    city: "Cambridge, MA",
    country: "United States",
    country_code: "US",
    lat: 42.377,
    lng: -71.1167,
    website: "https://www.physics.harvard.edu",
  },
  caltech: {
    id: "us:caltech",
    name: "Caltech",
    city: "Pasadena",
    country: "United States",
    country_code: "US",
    lat: 34.1377,
    lng: -118.1253,
    website: "https://www.pma.caltech.edu",
  },
  yale: {
    id: "us:yale",
    name: "Yale University",
    city: "New Haven",
    country: "United States",
    country_code: "US",
    lat: 41.3163,
    lng: -72.9223,
    website: "https://physics.yale.edu",
  },
  cornell: {
    id: "us:cornell",
    name: "Cornell University",
    city: "Ithaca",
    country: "United States",
    country_code: "US",
    lat: 42.4534,
    lng: -76.4735,
    website: "https://physics.cornell.edu",
  },
  berkeley: {
    id: "us:uc-berkeley",
    name: "UC Berkeley",
    city: "Berkeley",
    country: "United States",
    country_code: "US",
    lat: 37.8719,
    lng: -122.2585,
    website: "https://www2.eecs.berkeley.edu",
  },
  cambridge: {
    id: "gb:cambridge",
    name: "University of Cambridge",
    city: "Cambridge",
    country: "United Kingdom",
    country_code: "GB",
    lat: 52.2043,
    lng: 0.1218,
    website: "https://www.phy.cam.ac.uk",
  },
  toronto: {
    id: "ca:utoronto",
    name: "University of Toronto",
    city: "Toronto",
    country: "Canada",
    country_code: "CA",
    lat: 43.6629,
    lng: -79.3957,
    website: "https://www.physics.utoronto.ca",
  },
  ntu: {
    id: "sg:ntu",
    name: "Nanyang Technological University (NTU)",
    city: "Singapore",
    country: "Singapore",
    country_code: "SG",
    lat: 1.3483,
    lng: 103.6831,
    website: "https://www.ntu.edu.sg",
  },
  anu: {
    id: "au:anu",
    name: "Australian National University (ANU)",
    city: "Canberra",
    country: "Australia",
    country_code: "AU",
    lat: -35.2777,
    lng: 149.1185,
    website: "https://physics.anu.edu.au",
  },
  uchicago: {
    id: "us:uchicago",
    name: "University of Chicago",
    city: "Chicago",
    country: "United States",
    country_code: "US",
    lat: 41.7886,
    lng: -87.5987,
    website: "https://physics.uchicago.edu",
  },
  uw: {
    id: "us:uw",
    name: "University of Washington",
    city: "Seattle",
    country: "United States",
    country_code: "US",
    lat: 47.6553,
    lng: -122.3035,
    website: "https://phys.washington.edu",
  },
  heidelberg: {
    id: "de:heidelberg",
    name: "Heidelberg University",
    city: "Heidelberg",
    country: "Germany",
    country_code: "DE",
    lat: 49.4094,
    lng: 8.6942,
    website: "https://www.physik.uni-heidelberg.de",
  },
  kaist: {
    id: "kr:kaist",
    name: "KAIST",
    city: "Daejeon",
    country: "South Korea",
    country_code: "KR",
    lat: 36.3741,
    lng: 127.3655,
    website: "https://physics.kaist.ac.kr",
  },
  riken: {
    id: "jp:riken",
    name: "RIKEN",
    city: "Wako",
    country: "Japan",
    country_code: "JP",
    lat: 35.78,
    lng: 139.613,
    website: "https://www.riken.jp",
  },
};

function mapPhysSubfield(text: string): string {
  const l = text.toLowerCase();
  if (/quantum comput|quantum inform|qubit|entangl/i.test(l)) {
    return "Quantum Information & Computing";
  }
  if (/astro|cosmol|galax|exoplanet|solar|telescope/i.test(l)) {
    return "Astrophysics & Cosmology";
  }
  if (/amo|atomic|optic|photonic|laser|ultrafast/i.test(l)) {
    return "Optics, Photonics & Lasers";
  }
  if (/particle|high energy|collider|neutrino|string|hep/i.test(l)) {
    return "High Energy & Particle Physics";
  }
  if (/biophys|soft matter|active matter|biological/i.test(l)) {
    return "Biophysics & Soft Matter";
  }
  if (/nuclear|hadron|heavy ion/i.test(l)) return "Nuclear & Hadronic Physics";
  if (/gravit|relativ|ligo|black hole/i.test(l)) {
    return "Gravitational & Relativistic Physics";
  }
  if (/plasma|fusion|accelerat/i.test(l)) return "Plasma & Accelerator Physics";
  return "Condensed Matter & Materials";
}

function mapCsSubfield(text: string): string {
  const l = text.toLowerCase();
  if (/crypt|security|privacy/i.test(l)) return "Cryptography & Security";
  if (/vision|robot|graphic/i.test(l)) return "Computer Vision & Robotics";
  if (/system|distribut|network|database|architecture|os/i.test(l)) {
    return "Systems & Distributed Computing";
  }
  if (/algorithm|theory|complex/i.test(l)) return "Algorithms & Complexity Theory";
  if (/hci|human|interaction/i.test(l)) return "Human-Computer Interaction";
  return "Artificial Intelligence & Machine Learning";
}

async function scrapeStanfordPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://physics.stanford.edu/people/faculty", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="hb-card hb-vertical-card"').slice(1);
  for (const card of cards) {
    const pathMatch = card.match(/data-link-url=["']([^"']+)["']/i);
    const nameMatch = card.match(/data-link-text=["']([^"']+)["']/i);
    const titleMatch = card.match(/hb-subtitle[^>]*>([\s\S]*?)<\/span>/i);
    const mailMatch = card.match(/mailto:([^"']+)/i);
    const labMatch = card.match(
      /field-hs-person-links[\s\S]*?<a[^>]+href=["'](https?:\/\/[^"']+)["']/i
    );
    if (!pathMatch || !nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = new URL(pathMatch[1].trim(), "https://physics.stanford.edu").href;
    const rawLab = labMatch?.[1]?.trim();
    const labUrl = rawLab && isDirectFacultyOrLabUrl(rawLab) ? rawLab : facUrl;
    const titleStr = stripHtml(titleMatch?.[1] || "Professor");
    results.push({
      name,
      title: normalizeTitle(titleStr),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl,
      researchTopics: titleStr !== "Professor" ? titleStr.slice(0, 260) : null,
      field: "Physics",
      subfield: mapPhysSubfield(titleStr),
    });
  }
  return results;
}

async function scrapeHarvardPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://www.physics.harvard.edu/people/faculty", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<a href="/people/facpages/').slice(1);
  for (const card of cards) {
    const slugMatch = card.match(/^([^"']+)"/i);
    const nameMatch = card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const titleMatch = card.match(/field-hwp-person-prof-title[\s\S]*?<div>([\s\S]*?)<\/div>/i);
    if (!slugMatch || !nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = `https://www.physics.harvard.edu/people/facpages/${slugMatch[1].trim()}`;
    const titleStr = stripHtml(titleMatch?.[1] || "Professor");
    results.push({
      name,
      title: normalizeTitle(titleStr),
      email: null,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: titleStr.slice(0, 260) || null,
      field: "Physics",
      subfield: mapPhysSubfield(titleStr),
    });
  }
  return results;
}

async function scrapeCaltechPMA(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://www.pma.caltech.edu/people/faculty", 20000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="person-teaser__info">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["']([^"']+)["'][^>]*class="person-teaser__link"[^>]*>([\s\S]*?)<\/a>/i);
    const jobMatch = card.match(/<div class="person-teaser__job-title">([\s\S]*?)<\/div>/i);
    const cats = [...card.matchAll(/<span class="person-teaser__category__name">([\s\S]*?)<\/span>/gi)]
      .map((x) => stripHtml(x[1]))
      .filter(Boolean);
    if (!linkMatch) continue;
    const job = stripHtml(jobMatch?.[1] || "");
    if (!/professor/i.test(job)) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = new URL(linkMatch[1].trim(), "https://www.pma.caltech.edu").href;
    const topics = cats.join("; ").slice(0, 300);
    const isMath = /\bmathematics\b/i.test(job) && !/\bphysics\b/i.test(job);
    results.push({
      name,
      title: normalizeTitle(job),
      email: null,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: topics || null,
      field: isMath ? "Mathematics" : "Physics",
      subfield: isMath ? "Pure Mathematics & Algebra" : mapPhysSubfield(topics || job),
    });
  }
  return results;
}

async function scrapeYalePhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://physics.yale.edu/people/faculty", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('class="reference-card__heading"').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["'](\/profile\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const subMatch = card.match(/reference-card__subheading[^>]*>([\s\S]*?)<\/div>/i);
    const mailMatch = card.match(/mailto:([^"']+)/i);
    const altLink = card.match(/href=["'](\/profile\/[^"']+)["']/i);
    const name = linkMatch ? toTitleCase(stripHtml(linkMatch[2])) : "";
    if (!name || name.length < 3 || seen.has(name)) continue;
    const titleStr = stripHtml(subMatch?.[1] || "");
    if (!/professor|lecturer|faculty/i.test(titleStr)) continue;
    seen.add(name);
    const pathUrl = (linkMatch?.[1] || altLink?.[1] || "").trim();
    const facUrl = new URL(pathUrl, "https://physics.yale.edu").href;
    results.push({
      name,
      title: normalizeTitle(titleStr),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: titleStr.slice(0, 220) || null,
      field: "Physics",
      subfield: mapPhysSubfield(titleStr),
    });
  }
  return results;
}

async function scrapeCornellPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://physics.cornell.edu/faculty", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<article class="person-card"').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<h2[^>]*>\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const titleMatch = card.match(/<p class="person-title">([\s\S]*?)<\/p>/i);
    const deptMatch = card.match(/<p class="person-departments">([\s\S]*?)<\/p>/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = new URL(linkMatch[1].trim(), "https://physics.cornell.edu").href;
    const topics = stripHtml(deptMatch?.[1] || "");
    results.push({
      name,
      title: normalizeTitle(titleMatch?.[1] || "Professor"),
      email: null,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: topics || null,
      field: "Physics",
      subfield: mapPhysSubfield(topics),
    });
  }
  return results;
}

async function scrapeBerkeleyCS(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText(
    "https://www2.eecs.berkeley.edu/Faculty/Lists/CS/faculty.html",
    18000,
    1
  );
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="cc-image-list__item__content">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["'](\/Faculty\/Homepages\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const titleMatch = card.match(/<strong>([\s\S]*?)<\/strong>/i);
    const mailMatch = card.match(/([a-zA-Z0-9._%+-]+@(?:eecs\.)?berkeley\.edu)/i);
    const resMatch = card.match(/Research Interests:<\/strong>([\s\S]*?)(?:<br|<\/p>)/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = `https://www2.eecs.berkeley.edu${linkMatch[1].trim()}`;
    const topics = stripHtml(resMatch?.[1] || "").slice(0, 300);
    results.push({
      name,
      title: normalizeTitle(titleMatch?.[1] || "Professor"),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: topics || null,
      field: "Computer Science",
      subfield: mapCsSubfield(topics),
    });
  }
  return results;
}

async function scrapeCambridgePhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://www.phy.cam.ac.uk/people/", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="profile-body">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["']([^"']+)["'][^>]*class="profile-link"[^>]*>([\s\S]*?)<\/a>/i);
    const roleMatch = card.match(/<p class="profile-credits">([\s\S]*?)<\/p>/i);
    if (!linkMatch) continue;
    const rawName = stripHtml(linkMatch[2]).replace(/^(?:Prof|Dr)\.?\s*/i, "");
    const name = toTitleCase(rawName);
    const role = stripHtml(roleMatch?.[1] || "Professor");
    if (!name || name.length < 3 || seen.has(name)) continue;
    if (/administrator|manager|officer|coordinator|secretary|technician/i.test(role)) continue;
    seen.add(name);
    const facUrl = new URL(linkMatch[1].trim(), "https://www.phy.cam.ac.uk").href;
    results.push({
      name,
      title: normalizeTitle(role),
      email: null,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: role.slice(0, 220) || null,
      field: "Physics",
      subfield: mapPhysSubfield(role),
    });
  }
  return results;
}

async function scrapeTorontoPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://www.physics.utoronto.ca/members/", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const rows = html.split('<li class="hover:bg-slate-50">').slice(1);
  for (const row of rows) {
    const linkMatch = row.match(/<a[^>]+href=["'](\/members\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const roleMatch = row.match(/text-sm font-medium text-secondary[^>]*>([\s\S]*?)<\/div>/i);
    const mailMatch = row.match(/mailto:([^"']+)/i);
    if (!linkMatch) continue;
    const role = stripHtml(roleMatch?.[1] || "");
    if (!/professor/i.test(role)) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = `https://www.physics.utoronto.ca${linkMatch[1].trim()}`;
    results.push({
      name,
      title: normalizeTitle(role),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: null,
      field: "Physics",
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

async function scrapeNTUPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText(
    "https://www.ntu.edu.sg/spms/about-us/physics/people/faculty",
    18000,
    1
  );
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const rows = html.split(/<tr>\s*<td style="width:\s*18%">/i).slice(1);
  for (const row of rows) {
    const nameMatch = row.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i);
    const rankMatch = row.match(/<span style="font-size:\s*94%">([\s\S]*?)<\/span>/i);
    const profMatch = row.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*Profile/i);
    const webMatch = row.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*Website/i);
    const mailMatch = row.match(/mailto:([^"']+)/i);
    const resMatch = row.match(/Research[\s\S]*?<\/span>([\s\S]*?)<\/td>/i);
    if (!nameMatch) continue;
    let rawName = stripHtml(nameMatch[1]);
    if (rawName.includes(",")) {
      const [last, first] = rawName.split(",").map((s) => s.trim());
      rawName = `${first} ${last}`;
    }
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = profMatch?.[1]?.trim() || "https://www.ntu.edu.sg/spms/about-us/physics/people/faculty";
    const labUrl =
      webMatch?.[1]?.trim() && isDirectFacultyOrLabUrl(webMatch[1].trim())
        ? webMatch[1].trim()
        : facUrl;
    const topics = stripHtml(resMatch?.[1] || "").replace(/^[:\s]+/, "").slice(0, 280);
    results.push({
      name,
      title: normalizeTitle(rankMatch?.[1] || "Professor"),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl,
      researchTopics: topics || null,
      field: "Physics",
      subfield: mapPhysSubfield(topics),
    });
  }
  return results;
}

async function scrapeANUPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://physics.anu.edu.au/people/", 20000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const rows = html.split('<tr itemscope itemtype="http://schema.org/Person">').slice(1);
  for (const row of rows) {
    const linkMatch = row.match(/<a[^>]+href=["']([^"']*profile\.php\?ID=\d+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const lastMatch = row.match(/itemprop="familyName">([^<]+)</i);
    const firstMatch = row.match(/itemprop="givenName">([^<]+)</i);
    const c1 = row.match(/\$firstchunk\s*=\s*'([^']+)'/i);
    const c2 = row.match(/\$secondchunk\s*=\s*'([^']+)'/i);
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) =>
      stripHtml(x[1])
    );
    const pos = tds[tds.length - 1] || "";
    if (!linkMatch || !/professor/i.test(pos)) continue;
    const name = toTitleCase(
      firstMatch && lastMatch
        ? `${firstMatch[1].trim()} ${lastMatch[1].trim()}`
        : stripHtml(linkMatch[2])
    );
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = new URL(linkMatch[1].trim(), "https://physics.anu.edu.au").href;
    const email = c1 && c2 ? normalizeEmail(`${c1[1]}${c2[1]}`) : null;
    results.push({
      name,
      title: normalizeTitle(pos),
      email,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: null,
      field: "Physics",
      subfield: "Condensed Matter & Materials",
    });
  }
  return results;
}

async function scrapeUChicagoPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://physics.uchicago.edu/people/", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const blocks = html.split(/<li class="mix faculty\b/i).slice(1);
  for (const blk of blocks) {
    const clsEnd = blk.indexOf('">');
    const classes = clsEnd > 0 ? blk.slice(0, clsEnd).replace(/-/g, " ") : "";
    const linkMatch = blk.match(/<a[^>]+href=["'](https?:\/\/physics\.uchicago\.edu\/people\/profile\/[^"']+)["']/i);
    const nameMatch = blk.match(/<h5>([\s\S]*?)<\/h5>/i);
    const roleMatch = blk.match(/<b>([\s\S]*?)<\/b>/i);
    if (!linkMatch || !nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const role = stripHtml(roleMatch?.[1] || "Professor");
    results.push({
      name,
      title: normalizeTitle(role),
      email: null,
      facultyUrl: linkMatch[1].trim(),
      labUrl: linkMatch[1].trim(),
      researchTopics: classes ? classes.slice(0, 200) : null,
      field: "Physics",
      subfield: mapPhysSubfield(classes),
    });
  }
  return results;
}

async function scrapeUWPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://phys.washington.edu/people/faculty", 18000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const blocks = html.split('<div class="details">').slice(1);
  for (const blk of blocks) {
    const linkMatch = blk.match(/views-field-title[\s\S]*?<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const titleMatch = blk.match(/views-field-field-job-title[\s\S]*?<div[^>]*>([\s\S]*?)<\/div>/i);
    const mailMatch = blk.match(/mailto:([^"']+)/i);
    const fields = [...blk.matchAll(/<a[^>]+href=["']\/fields\/[^"']+["'][^>]*>([^<]+)<\/a>/gi)]
      .map((x) => stripHtml(x[1]))
      .filter(Boolean);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = new URL(linkMatch[1].trim(), "https://phys.washington.edu").href;
    const topics = fields.join("; ");
    results.push({
      name,
      title: normalizeTitle(titleMatch?.[1] || "Professor"),
      email: normalizeEmail(mailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: topics || null,
      field: "Physics",
      subfield: mapPhysSubfield(topics),
    });
  }
  return results;
}

async function enrichMissingEmails(
  records: GlobalFacultyRecord[],
  maxFetch = 30
): Promise<GlobalFacultyRecord[]> {
  const candidates = records.filter((r) => !r.email && /^https?:\/\//i.test(r.facultyUrl)).slice(0, maxFetch);
  await mapConcurrent(candidates, 6, async (rec) => {
    const html = await fetchText(rec.facultyUrl, 7000, 0);
    if (!html) return;
    const mailMatch = html.match(/mailto:([^"'?\s>]+)/i);
    if (mailMatch?.[1]) {
      const decoded = stripHtml(mailMatch[1]);
      const normalized = normalizeEmail(decoded);
      if (normalized && !/^(webmaster|info|admin|help|contact|office)@/i.test(normalized)) {
        rec.email = normalized;
      }
    }
  });
  return records;
}

async function scrapeHeidelbergPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText(
    "https://www.physik.uni-heidelberg.de/personen",
    20000,
    1
  );
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const rows = html.split("<tr>").slice(1);
  for (const row of rows) {
    if (!/Prof\./i.test(row)) continue;
    const linkMatch = row.match(
      /<a[^>]+href=['"](\/personen\/\d+[^'"]*)['"][^>]*>([\s\S]*?)<\/a>/i
    );
    const mailMatch = row.match(/mailto:([^'"]+)/i);
    if (!linkMatch) continue;
    const rawText = stripHtml(linkMatch[2]);
    // Format: "Last, First, Prof. Dr. rer. nat."
    const parts = rawText.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const name = toTitleCase(`${parts[1]} ${parts[0]}`.replace(/Prof\.|Dr\.|rer\.|nat\.|h\.c\./gi, "").trim());
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = `https://www.physik.uni-heidelberg.de${linkMatch[1].trim()}`;
    const email = normalizeEmail(mailMatch?.[1]);
    let subfield = "Condensed Matter & Materials";
    if (email && /@ita|@zah|@ari/i.test(email)) subfield = "Astrophysics & Cosmology";
    else if (email && /@thphys|@physi/i.test(email)) subfield = "High Energy & Particle Physics";
    else if (email && /@iup/i.test(email)) subfield = "Plasma & Accelerator Physics";
    results.push({
      name,
      title: "Professor",
      email,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: parts.slice(2).join(", ") || null,
      field: "Physics",
      subfield,
    });
  }
  return results;
}

async function scrapeKAISTPhysics(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText(
    "https://physics.kaist.ac.kr/index.php?mid=p_people1&category=193",
    18000,
    1
  );
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const cards = html.split('<ul class="text_area tpad_20">').slice(1);
  for (const card of cards) {
    const infoMatch = card.match(/<a[^>]+href=["'](\/\d+)["'][^>]*>Further Info/i);
    const lis = [...card.matchAll(/<li>([\s\S]*?)<\/li>/gi)].map((x) => x[1]);
    const nameLi = lis.find((l) => /nomal_/i.test(l)) || "";
    const rankMatch = nameLi.match(/<span[^>]*>([\s\S]*?)<\/span>/i);
    const rawName = stripHtml(nameLi.replace(/<span[\s\S]*?<\/span>/i, ""))
      .replace(/\([^)]*\)/g, "")
      .trim();
    let name = rawName;
    if (name.includes(",")) {
      const [last, first] = name.split(",").map((s) => s.trim());
      name = `${first} ${last}`;
    }
    name = toTitleCase(name);
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const mailMatch = card.match(/([a-zA-Z0-9._%+-]+\s*(?:\(at\)|\[at\]|@)\s*kaist\.ac\.kr)/i);
    const webMatch = card.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*class=["']homepage["']/i);
    const textLis = card.match(/<ul class="text_box3">([\s\S]*?)<\/ul>/i)?.[1] || "";
    const boxItems = [...textLis.matchAll(/<li>([\s\S]*?)<\/li>/gi)].map((x) => stripHtml(x[1]));
    const topics = boxItems.length >= 4 ? boxItems[boxItems.length - 1] : "";
    const profileUrl = infoMatch
      ? `https://physics.kaist.ac.kr${infoMatch[1]}`
      : "https://physics.kaist.ac.kr/index.php?mid=p_people1&category=193";
    const labUrl = webMatch?.[1]?.trim() && isDirectFacultyOrLabUrl(webMatch[1].trim())
      ? webMatch[1].trim()
      : profileUrl;
    results.push({
      name,
      title: normalizeTitle(rankMatch?.[1] || "Professor"),
      email: normalizeEmail(mailMatch?.[1] || ""),
      facultyUrl: profileUrl,
      labUrl,
      researchTopics: topics || null,
      field: "Physics",
      subfield: mapPhysSubfield(topics),
    });
  }
  return results;
}

async function scrapeRIKEN(): Promise<GlobalFacultyRecord[]> {
  const html = await fetchText("https://www.riken.jp/en/research/pilist/", 20000, 1);
  if (!html) return [];
  const results: GlobalFacultyRecord[] = [];
  const seen = new Set<string>();
  const rows = html.split(/<tr[^>]*>/i).slice(1);
  for (const row of rows) {
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => x[1]);
    if (tds.length < 3) continue;
    let rawName = stripHtml(tds[0]);
    if (rawName.includes(",")) {
      const [last, first] = rawName.split(",").map((s) => s.trim());
      rawName = `${first} ${last}`;
    }
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || seen.has(name)) continue;
    const center = stripHtml(tds[1]);
    const labName = stripHtml(tds[2]);
    const labMatch = tds[2].match(/href=["']([^"']+)["']/i);
    if (!labMatch) continue;
    const labUrl = new URL(labMatch[1].trim(), "https://www.riken.jp").href;
    // Focus on STEM research centers to keep directory sharp
    let field = "Physics";
    let subfield = mapPhysSubfield(`${center} ${labName}`);
    if (/Quantum Computing|RQC/i.test(center)) {
      field = "Physics";
      subfield = "Quantum Information & Computing";
    } else if (/Advanced Intelligence|AIP|Computational Science|R-CCS/i.test(center)) {
      field = "Computer Science";
      subfield = mapCsSubfield(`${center} ${labName}`);
    } else if (/Brain Science|CBS|Biosystems|BDR|Integrative Medical|IMS/i.test(center)) {
      field = "Biology & Life Sciences";
      subfield = "Molecular & Cell Biology";
    } else if (/Sustainable Resource|CSRS|Cataly/i.test(center)) {
      field = "Chemistry";
      subfield = "Catalysis & Materials Chemistry";
    } else if (!/Emergent Matter|CEMS|Nishina|RNC|Theoretical|iTHEMS|RAP|Photonics|CPR|Pioneering|Qubit/i.test(center)) {
      continue;
    }
    seen.add(name);
    results.push({
      name,
      title: "Principal Investigator / Lab Head",
      email: null,
      facultyUrl: labUrl,
      labUrl,
      researchTopics: `${labName} (${center})`.slice(0, 260),
      field,
      subfield,
    });
    if (results.length >= 160) break;
  }
  return results;
}

const GLOBAL_SNAPSHOT_FILE = path.join(
  process.cwd(),
  "data",
  "global-faculty-snapshot.json"
);

type GlobalSnapshotMap = Record<
  string,
  { inst: GlobalInstituteSpec; list: GlobalFacultyRecord[] }
>;

export async function syncGlobalUniversityFaculty(): Promise<{
  professorsAdded: number;
  institutesScraped: number;
}> {
  const jobs: Array<[GlobalInstituteSpec, () => Promise<GlobalFacultyRecord[]>]> = [
    [GLOBAL_INSTITUTES.stanford, scrapeStanfordPhysics],
    [
      GLOBAL_INSTITUTES.harvard,
      async () => enrichMissingEmails(await scrapeHarvardPhysics(), 46),
    ],
    [GLOBAL_INSTITUTES.caltech, scrapeCaltechPMA],
    [GLOBAL_INSTITUTES.yale, scrapeYalePhysics],
    [GLOBAL_INSTITUTES.cornell, scrapeCornellPhysics],
    [GLOBAL_INSTITUTES.berkeley, scrapeBerkeleyCS],
    [
      GLOBAL_INSTITUTES.cambridge,
      async () => enrichMissingEmails(await scrapeCambridgePhysics(), 20),
    ],
    [GLOBAL_INSTITUTES.toronto, scrapeTorontoPhysics],
    [GLOBAL_INSTITUTES.ntu, scrapeNTUPhysics],
    [GLOBAL_INSTITUTES.anu, scrapeANUPhysics],
    [
      GLOBAL_INSTITUTES.uchicago,
      async () => enrichMissingEmails(await scrapeUChicagoPhysics(), 70),
    ],
    [GLOBAL_INSTITUTES.uw, scrapeUWPhysics],
    [GLOBAL_INSTITUTES.heidelberg, scrapeHeidelbergPhysics],
    [GLOBAL_INSTITUTES.kaist, scrapeKAISTPhysics],
    [GLOBAL_INSTITUTES.riken, scrapeRIKEN],
  ];

  const results = await mapConcurrent(jobs, 5, async ([inst, fn]) => ({
    inst,
    list: await fn(),
  }));

  let snapshot: GlobalSnapshotMap = {};
  try {
    if (fs.existsSync(GLOBAL_SNAPSHOT_FILE)) {
      snapshot = JSON.parse(
        fs.readFileSync(GLOBAL_SNAPSHOT_FILE, "utf8")
      ) as GlobalSnapshotMap;
    }
  } catch {
    snapshot = {};
  }

  let dirty = false;
  const merged: Array<{ inst: GlobalInstituteSpec; list: GlobalFacultyRecord[] }> = [];
  for (const { inst, list } of results) {
    if (list.length > 0) {
      snapshot[inst.id] = { inst, list };
      dirty = true;
      merged.push({ inst, list });
    } else if (snapshot[inst.id]?.list?.length) {
      merged.push(snapshot[inst.id]);
    }
  }

  if (dirty && !process.env.CI) {
    try {
      fs.mkdirSync(path.dirname(GLOBAL_SNAPSHOT_FILE), { recursive: true });
      fs.writeFileSync(GLOBAL_SNAPSHOT_FILE, JSON.stringify(snapshot, null, 2));
    } catch {
      // ignore read-only FS
    }
  }

  const db = getDb();
  const now = new Date().toISOString();
  let professorsAdded = 0;
  let institutesScraped = 0;

  const upsertInst = db.prepare(`
    INSERT INTO institutions (
      id, inspire_id, ror_id, name, short_name, country, country_code,
      city, website_url, latitude, longitude, papers_count, created_at, updated_at
    ) VALUES (?, NULL, NULL, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      city = excluded.city,
      website_url = excluded.website_url,
      updated_at = excluded.updated_at
  `);

  const upsertProf = db.prepare(`
    INSERT INTO scientists (
      id, name, title, primary_field, subfields, arxiv_categories,
      institution_id, institution_name, country, country_code, city,
      orcid, inspire_id, openalex_id, email, homepage_url, lab_url,
      research_summary, publications_count, citations_count,
      last_crawled_at, last_webpage_update_at, webpage_status, content_hash,
      source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, 0, 0, ?, ?, 'active', ?, ?, ?, ?)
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

  for (const { inst, list } of merged) {
    if (list.length === 0) continue;
    institutesScraped++;
    upsertInst.run(
      inst.id,
      inst.name,
      inst.country,
      inst.country_code,
      inst.city,
      inst.website,
      inst.lat ?? COUNTRY_CENTROIDS[inst.country_code]?.lat ?? 0,
      inst.lng ?? COUNTRY_CENTROIDS[inst.country_code]?.lng ?? 0,
      now,
      now
    );

    for (const p of list) {
      const slug = crypto
        .createHash("sha1")
        .update(`${inst.id}:${p.field}:${p.name.toLowerCase()}`)
        .digest("hex")
        .slice(0, 12);
      const sciId = `glb-fac:${slug}`;
      const bestUrl = isDirectFacultyOrLabUrl(p.labUrl) ? p.labUrl : p.facultyUrl;
      const summary = p.researchTopics
        ? `${p.title} in ${p.field} at ${inst.name} (${inst.city}, ${inst.country}). Focus: ${p.researchTopics}`
        : `${p.title} in ${p.subfield} (${p.field}) at ${inst.name} (${inst.city}, ${inst.country}).`;

      upsertProf.run(
        sciId,
        p.name,
        p.title,
        p.field,
        JSON.stringify([p.subfield]),
        inst.id,
        inst.name,
        inst.country,
        inst.country_code,
        inst.city,
        p.email,
        p.facultyUrl,
        bestUrl,
        summary,
        now,
        now,
        crypto.createHash("sha1").update(bestUrl).digest("hex").slice(0, 16),
        "global-dept-directory",
        now,
        now
      );
      professorsAdded++;

      insertUpdate.run(
        `upd_glb_${slug}`,
        sciId,
        bestUrl,
        `Indexed ${p.title} ${p.name} (${inst.name}, ${inst.country_code}) faculty/lab webpage.`,
        now
      );
    }
  }

  return { professorsAdded, institutesScraped };
}
