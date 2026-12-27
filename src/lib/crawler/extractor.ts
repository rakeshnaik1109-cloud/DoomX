import { stripHtml } from "../physics-taxonomy";
import type { DegreeLevel } from "../types";

export interface ExtractedPageContent {
  title: string;
  description: string;
  text: string;
  candidateLinks: string[];
}

export interface ExtractedVacancy {
  title: string;
  degree_level: DegreeLevel;
  subfield: string;
  description: string;
  funding_info: string | null;
  deadline: string | null;
  source_url: string;
}

const SUBPAGE_KEYWORDS = [
  "position",
  "opening",
  "vacanc",
  "join",
  "career",
  "phd",
  "postdoc",
  "master",
  "recruit",
  "opportunit",
  "jobs",
  "thesis",
];

const HIRING_SIGNAL_REGEX =
  /\b(open position|openings|vacanc(?:y|ies)|we are hiring|we are looking for|looking for a|seeking a|applications are invited|invite applications|prospective students|apply now|apply by|fellowship available|funded phd|funded postdoc|join our group|join the group|join my group|available for motivated|interested candidates|email your cv|send your cv|thesis topic|master(?:'s)? thesis|phd position|postdoc(?:toral)? position|postdoc(?:toral)? fellowship|research intern|summer intern|project associate|project assistant)\b/i;

const DEGREE_CONTEXT_REGEX =
  /\b(ph\.?d|int\.?-?ph\.?d|doctoral|doctorate|postdoc|post-doc|postdoctoral|master(?:'s)?|m\.?sc\.?|m\.?tech\.?|jrf|srf|junior research fellow|senior research fellow|project associate|project assistant|research assistant|research intern|summer intern|intern(?:ship)?|faculty|assistant professor|tenure[- ]track)\b/i;

const SUBFIELD_RULES: Array<{ subfield: string; pattern: RegExp }> = [
  {
    subfield: "Quantum Information & Computing",
    pattern: /\b(quantum comput|qubit|quantum information|quantum entanglement|quantum error|quantum simulator|neutral atom|ion trap)\b/i,
  },
  {
    subfield: "Optics, Photonics & Lasers",
    pattern: /\b(optics|photonic|laser|cavity qed|ultrafast|attosecond|nonlinear optics|metamaterial)\b/i,
  },
  {
    subfield: "Astrophysics & Cosmology",
    pattern: /\b(astrophys|cosmolog|exoplanet|galaxy|black hole|dark matter|dark energy|telescope|observatory|cmb)\b/i,
  },
  {
    subfield: "High Energy & Particle Physics",
    pattern: /\b(particle physics|high energy|collider|lhc|cern|neutrino|quark|higgs|hep-th|hep-ph|hep-ex)\b/i,
  },
  {
    subfield: "Condensed Matter & Materials",
    pattern: /\b(condensed matter|superconduct|graphene|topological insulator|2d material|spin liquid|quantum material|solid state)\b/i,
  },
  {
    subfield: "Biophysics & Soft Matter",
    pattern: /\b(biophys|soft matter|active matter|molecular motor|cellular|polymer|biomolecular)\b/i,
  },
  {
    subfield: "Plasma & Accelerator Physics",
    pattern: /\b(plasma|fusion|tokamak|accelerator|beamline|synchrotron)\b/i,
  },
  {
    subfield: "Gravitational & Relativistic Physics",
    pattern: /\b(gravitational wave|ligo|virgo|general relativity|spacetime|numerical relativity)\b/i,
  },
  {
    subfield: "Nuclear & Hadronic Physics",
    pattern: /\b(nuclear physics|hadron|heavy ion|isotope|nuclear structure)\b/i,
  },
];

const MONTHS: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
};

export function extractHtmlMetadataAndText(
  html: string,
  baseUrl: string
): ExtractedPageContent {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripHtml(titleMatch[1]).slice(0, 200) : "";

  const descMatch = html.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i
  );
  const description = descMatch ? stripHtml(descMatch[1]).slice(0, 400) : "";

  // Preserve block boundaries as newlines before stripping tags
  const blockSeparated = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");

  const lines = blockSeparated
    .split("\n")
    .map((line) => stripHtml(line))
    .filter((line) => line.length >= 4);

  const text = lines.join("\n").slice(0, 40000);

  // Discover promising recruitment / lab subpages on the same origin
  const candidateLinks: string[] = [];
  const seen = new Set<string>();
  let parsedBase: URL | null = null;
  try {
    parsedBase = new URL(baseUrl);
  } catch {
    parsedBase = null;
  }

  if (parsedBase) {
    const hrefRegex = /href=["']([^"'#]+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = hrefRegex.exec(html)) !== null) {
      const rawHref = m[1].trim();
      if (
        !rawHref ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("javascript:") ||
        /\.(pdf|jpg|jpeg|png|gif|zip|css|js)$/i.test(rawHref)
      ) {
        continue;
      }
      try {
        const resolved = new URL(rawHref, parsedBase.origin);
        if (resolved.origin !== parsedBase.origin) continue;
        if (resolved.href === parsedBase.href) continue;
        const lower = `${resolved.pathname} ${resolved.search}`.toLowerCase();
        if (SUBPAGE_KEYWORDS.some((kw) => lower.includes(kw))) {
          if (!seen.has(resolved.href)) {
            seen.add(resolved.href);
            candidateLinks.push(resolved.href);
            if (candidateLinks.length >= 4) break;
          }
        }
      } catch {
        // ignore invalid href
      }
    }
  }

  return { title, description, text, candidateLinks };
}

function parseDeadlineFromText(text: string): string | null {
  const iso = text.match(/\b(202[6-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (iso) return iso[0];

  const monthFirst = text.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(202[6-9]|203\d)\b/i
  );
  if (monthFirst) {
    const mm = MONTHS[monthFirst[1].toLowerCase()];
    const dd = monthFirst[2].padStart(2, "0");
    if (mm) return `${monthFirst[3]}-${mm}-${dd}`;
  }

  const dayFirst = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+(202[6-9]|203\d)\b/i
  );
  if (dayFirst) {
    const mm = MONTHS[dayFirst[2].toLowerCase()];
    const dd = dayFirst[1].padStart(2, "0");
    if (mm) return `${dayFirst[3]}-${mm}-${dd}`;
  }

  return null;
}

function inferDegreeLevel(text: string): DegreeLevel {
  if (/\b(postdoc|post-doc|postdoctoral)\b/i.test(text)) return "PostDoc";
  if (/\b(ph\.?d|int\.?-?ph\.?d|doctoral|doctorate)\b/i.test(text)) return "PhD";
  if (/\b(master(?:'s)?|m\.?sc\.?|m\.?tech\.?)\b/i.test(text)) return "Master";
  if (/\b(faculty|assistant professor|tenure[- ]track)\b/i.test(text)) return "Faculty";
  return "Research Assistant";
}

function inferSubfield(text: string, fallbackSubfield: string): string {
  for (const rule of SUBFIELD_RULES) {
    if (rule.pattern.test(text)) return rule.subfield;
  }
  return fallbackSubfield;
}

export function extractVacanciesFromText(
  text: string,
  sourceUrl: string,
  fallbackSubfield: string
): ExtractedVacancy[] {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 22);

  const found: ExtractedVacancy[] = [];
  const seenTitles = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const windowText = [lines[i], lines[i + 1] || ""].join(" ");
    if (
      /\b(no open positions|no vacancies|currently no openings|not hiring|defended|congratulations|graduated|alumni|joined (?:our|the) group|joins as|moved to|welcome to|aug(?:ust)?\s+201\d|201[0-9]|202[0-4])\b/i.test(
        windowText
      )
    ) {
      continue;
    }
    if (
      HIRING_SIGNAL_REGEX.test(windowText) &&
      DEGREE_CONTEXT_REGEX.test(windowText)
    ) {
      const degree = inferDegreeLevel(windowText);
      const subfield = inferSubfield(windowText, fallbackSubfield);
      const deadline = parseDeadlineFromText(
        [lines[i], lines[i + 1] || "", lines[i + 2] || ""].join(" ")
      );
      const hasFunding = /\b(funded|stipend|fellowship|scholarship|salary|paid|dst|serb|csir|gate|jrf|srf|anrf)\b/i.test(
        windowText
      );

      const rawTitle =
        lines[i].length <= 120 &&
        lines[i].length >= 24 &&
        HIRING_SIGNAL_REGEX.test(lines[i])
          ? lines[i]
          : `${degree} Position in ${subfield}`;
      const normalizedKey = `${degree}:${rawTitle.toLowerCase().slice(0, 50)}`;

      if (seenTitles.has(normalizedKey)) continue;
      seenTitles.add(normalizedKey);

      found.push({
        title: rawTitle,
        degree_level: degree,
        subfield,
        description: windowText.slice(0, 600),
        funding_info: hasFunding ? "Funded / Fellowship details mentioned on lab page" : null,
        deadline,
        source_url: sourceUrl,
      });

      if (found.length >= 3) break;
    }
  }

  return found;
}
