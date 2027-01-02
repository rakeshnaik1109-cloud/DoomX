import type { DegreeLevel } from "./types";

export const PHYSICS_SUBFIELDS = [
  "High Energy & Particle Physics",
  "Astrophysics & Cosmology",
  "Quantum Information & Computing",
  "Condensed Matter & Materials",
  "Optics, Photonics & Lasers",
  "Nuclear & Hadronic Physics",
  "Gravitational & Relativistic Physics",
  "Biophysics & Soft Matter",
  "Plasma & Accelerator Physics",
  "Mathematical & Theoretical Physics",
] as const;

export const ACADEMIC_FIELDS = [
  { id: "Physics", label: "Physics", status: "active" as const },
  { id: "Computer Science", label: "Computer Science", status: "active" as const },
  { id: "Biology & Life Sciences", label: "Biology & Life Sciences", status: "active" as const },
  { id: "Chemistry", label: "Chemistry", status: "active" as const },
  { id: "Mathematics", label: "Mathematics", status: "active" as const },
  { id: "Earth & Climate Science", label: "Earth & Climate Science", status: "active" as const },
] as const;

export const FIELD_SUBFIELDS: Record<string, readonly string[]> = {
  Physics: PHYSICS_SUBFIELDS,
  "Computer Science": [
    "Artificial Intelligence & Machine Learning",
    "Systems & Distributed Computing",
    "Cryptography & Security",
    "Computer Vision & Robotics",
    "Algorithms & Complexity Theory",
    "Human-Computer Interaction",
  ],
  "Biology & Life Sciences": [
    "Molecular & Cell Biology",
    "Genomics & Bioinformatics",
    "Neuroscience & Neural Circuits",
    "Structural Biology & Cryo-EM",
    "Synthetic Biology",
    "Ecology & Evolutionary Biology",
  ],
  Chemistry: [
    "Organic & Medicinal Chemistry",
    "Catalysis & Materials Chemistry",
    "Computational & Quantum Chemistry",
    "Analytical & Physical Chemistry",
    "Electrochemistry & Clean Energy",
  ],
  Mathematics: [
    "Pure Mathematics & Algebra",
    "Partial Differential Equations",
    "Probability & Statistics",
    "Geometry & Topology",
    "Applied & Computational Math",
  ],
  "Earth & Climate Science": [
    "Climate Modeling & Atmospheric Science",
    "Geophysics & Seismology",
    "Oceanography & Marine Science",
    "Geochemistry & Planetary Science",
  ],
};

export function mapArxivCategoriesToSubfields(categories: string[] = []): string[] {
  const mapped = new Set<string>();
  for (const raw of categories) {
    const cat = raw.toLowerCase();
    if (cat.startsWith("hep-")) {
      mapped.add("High Energy & Particle Physics");
    } else if (cat.startsWith("astro-ph")) {
      mapped.add("Astrophysics & Cosmology");
    } else if (cat === "quant-ph") {
      mapped.add("Quantum Information & Computing");
    } else if (cat.startsWith("cond-mat")) {
      mapped.add("Condensed Matter & Materials");
    } else if (cat === "physics.optics") {
      mapped.add("Optics, Photonics & Lasers");
    } else if (cat.startsWith("nucl-")) {
      mapped.add("Nuclear & Hadronic Physics");
    } else if (cat === "gr-qc") {
      mapped.add("Gravitational & Relativistic Physics");
    } else if (cat === "physics.bio-ph") {
      mapped.add("Biophysics & Soft Matter");
    } else if (cat === "physics.plasm-ph" || cat === "physics.acc-ph") {
      mapped.add("Plasma & Accelerator Physics");
    } else if (cat === "math-ph" || cat === "math") {
      mapped.add("Mathematical & Theoretical Physics");
    } else if (cat.startsWith("physics")) {
      mapped.add("Condensed Matter & Materials");
    }
  }
  if (mapped.size === 0) {
    mapped.add("High Energy & Particle Physics");
  }
  return Array.from(mapped);
}

export function mapInspireRanksToDegreeLevels(
  ranks: string[] = [],
  title = "",
  description = ""
): DegreeLevel[] {
  const levels = new Set<DegreeLevel>();
  const text = `${title} ${description}`.toLowerCase();

  for (const r of ranks) {
    const upper = r.toUpperCase();
    if (upper === "PHD") levels.add("PhD");
    else if (upper === "POSTDOC") levels.add("PostDoc");
    else if (upper === "MASTER") levels.add("Master");
    else if (upper === "JUNIOR" || upper === "SENIOR" || upper === "FACULTY") {
      levels.add("Faculty");
    } else if (upper === "STAFF" || upper === "VISITOR") {
      levels.add("Research Assistant");
    }
  }

  if (/\b(ph\.?d|doctoral|doctorate)\b/i.test(text)) levels.add("PhD");
  if (/\b(postdoc|post-doc|postdoctoral)\b/i.test(text)) levels.add("PostDoc");
  if (/\b(m\.?sc|master|masters|master's)\b/i.test(text)) levels.add("Master");
  if (/\b(research assistant|research engineer|ra position)\b/i.test(text)) {
    levels.add("Research Assistant");
  }

  if (levels.size === 0) {
    levels.add("PostDoc");
  }
  return Array.from(levels);
}

/** Malformed pages contain entities outside Unicode; those must not throw. */
function codePointToText(code: number): string {
  if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return " ";
  if (code >= 0xd800 && code <= 0xdfff) return " ";
  return String.fromCodePoint(code);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      return codePointToText(parseInt(hex, 16));
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      return codePointToText(parseInt(dec, 10));
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, "&") // last, so "&amp;lt;" stays the literal text "&lt;"
    .replace(/\s+/g, " ")
    .trim();
}

export function isDirectFacultyOrLabUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  if (/^https?:\/\/(?:www\.)?orcid\.org\//i.test(url)) return false;
  if (/^https?:\/\/inspirehep\.net\/authors\//i.test(url)) return false;
  if (/^https?:\/\/europepmc\.org\b/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, "");
    if (
      !path &&
      !parsed.search &&
      !/^(web|home|labs?|groups?)\./i.test(parsed.hostname) &&
      !/\.(github\.io|gitlab\.io|pages\.dev)$/i.test(parsed.hostname)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function countryCodeToFlag(code: string): string {
  if (!code || code.length !== 2) return "🌐";
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "🌐";
  return String.fromCodePoint(
    ...upper.split("").map((char) => 127397 + char.charCodeAt(0))
  );
}

export const COUNTRY_CENTROIDS: Record<string, { lat: number; lng: number; region: string }> = {
  US: { lat: 39.8, lng: -98.6, region: "North America" },
  CA: { lat: 56.1, lng: -106.3, region: "North America" },
  MX: { lat: 23.6, lng: -102.5, region: "North America" },
  BR: { lat: -14.2, lng: -51.9, region: "South America" },
  AR: { lat: -38.4, lng: -63.6, region: "South America" },
  CL: { lat: -35.6, lng: -71.5, region: "South America" },
  GB: { lat: 55.3, lng: -3.4, region: "Europe" },
  DE: { lat: 51.1, lng: 10.4, region: "Europe" },
  CH: { lat: 46.8, lng: 8.2, region: "Europe" },
  FR: { lat: 46.2, lng: 2.2, region: "Europe" },
  IT: { lat: 41.8, lng: 12.5, region: "Europe" },
  ES: { lat: 40.4, lng: -3.7, region: "Europe" },
  NL: { lat: 52.1, lng: 5.2, region: "Europe" },
  SE: { lat: 60.1, lng: 18.6, region: "Europe" },
  NO: { lat: 60.4, lng: 8.4, region: "Europe" },
  DK: { lat: 56.2, lng: 9.5, region: "Europe" },
  FI: { lat: 61.9, lng: 25.7, region: "Europe" },
  PL: { lat: 51.9, lng: 19.1, region: "Europe" },
  AT: { lat: 47.5, lng: 14.5, region: "Europe" },
  BE: { lat: 50.5, lng: 4.4, region: "Europe" },
  PT: { lat: 39.3, lng: -8.2, region: "Europe" },
  CZ: { lat: 49.8, lng: 15.4, region: "Europe" },
  IE: { lat: 53.1, lng: -7.6, region: "Europe" },
  HR: { lat: 45.1, lng: 15.2, region: "Europe" },
  IS: { lat: 64.9, lng: -19.0, region: "Europe" },
  GR: { lat: 39.0, lng: 21.8, region: "Europe" },
  HU: { lat: 47.1, lng: 19.5, region: "Europe" },
  RO: { lat: 45.9, lng: 24.9, region: "Europe" },
  SI: { lat: 46.1, lng: 14.9, region: "Europe" },
  IL: { lat: 31.0, lng: 34.8, region: "Middle East" },
  SA: { lat: 23.8, lng: 45.0, region: "Middle East" },
  AE: { lat: 23.4, lng: 53.8, region: "Middle East" },
  IR: { lat: 32.4, lng: 53.7, region: "Middle East" },
  TR: { lat: 38.9, lng: 35.2, region: "Middle East" },
  IN: { lat: 20.5, lng: 78.9, region: "Asia" },
  CN: { lat: 35.8, lng: 104.1, region: "Asia" },
  JP: { lat: 36.2, lng: 138.2, region: "Asia" },
  KR: { lat: 35.9, lng: 127.7, region: "Asia" },
  SG: { lat: 1.3, lng: 103.8, region: "Asia" },
  TW: { lat: 23.6, lng: 120.9, region: "Asia" },
  HK: { lat: 22.3, lng: 114.2, region: "Asia" },
  PK: { lat: 30.3, lng: 69.3, region: "Asia" },
  BD: { lat: 23.7, lng: 90.3, region: "Asia" },
  ID: { lat: -0.8, lng: 113.9, region: "Asia" },
  MY: { lat: 4.2, lng: 101.9, region: "Asia" },
  TH: { lat: 15.8, lng: 100.9, region: "Asia" },
  VN: { lat: 14.0, lng: 108.2, region: "Asia" },
  PH: { lat: 12.8, lng: 121.7, region: "Asia" },
  AU: { lat: -25.2, lng: 133.7, region: "Oceania" },
  NZ: { lat: -40.9, lng: 174.8, region: "Oceania" },
  ZA: { lat: -30.5, lng: 22.9, region: "Africa" },
  EG: { lat: 26.8, lng: 30.8, region: "Africa" },
  NG: { lat: 9.1, lng: 8.7, region: "Africa" },
  KE: { lat: -0.0, lng: 37.9, region: "Africa" },
  CO: { lat: 4.6, lng: -74.3, region: "South America" },
  PE: { lat: -9.2, lng: -75.0, region: "South America" },
  RU: { lat: 61.5, lng: 105.3, region: "Europe" },
  UA: { lat: 48.4, lng: 31.2, region: "Europe" },
  SK: { lat: 48.7, lng: 19.7, region: "Europe" },
  RS: { lat: 44.0, lng: 21.0, region: "Europe" },
  BG: { lat: 42.7, lng: 25.5, region: "Europe" },
};
