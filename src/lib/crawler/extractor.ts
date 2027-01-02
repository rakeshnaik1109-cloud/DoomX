import { stripHtml } from "../physics-taxonomy";
import { isExpired, isIsoDate } from "../shared/dates";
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

/** Raise this when the rules change, so unchanged pages are read again. */
export const EXTRACTOR_VERSION = 3;

const SUBPAGE_REGEX =
  /(position|opening|vacanc|join|career|phd|ph\.d|postdoc|post-doc|doctora|master|recruit|opportunit|\bjobs?\b|thesis|hiring|prospective|stellen|karriere|offene|abschlussarbeit|emploi|recrutement|rejoindre|empleo|oferta|vagas|oportunidad|lavora|募集|採用|招生|招聘|채용|모집)/i;

// Accented and CJK letters are not "word" characters to \b, so phrases in other
// languages are matched as plain text.
const HIRING_SIGNAL_REGEX =
  /\b(?:open(?:ing)? positions?|openings?\b|positions? (?:is |are )?(?:currently |now )?(?:open|available)|vacanc(?:y|ies)|(?:we|i) (?:are|am) (?:currently |now |always |actively )?(?:hiring|recruiting|looking for|seeking)|(?:is|are) (?:currently |now |always |actively )?(?:hiring|recruiting|looking for|seeking)|looking for (?:a|an|motivated|highly|talented|new)|seeking (?:a|an|motivated|highly|talented)|applications? (?:is|are) invited|invites? applications?|applications? (?:is|are) (?:now )?open|accepting (?:new )?(?:applications|students|ph\.?d)|prospective students|apply now|apply by|fellowships? available|funded ph\.?d|funded postdoc|join (?:our|the|my) (?:group|lab|team)|available for motivated|interested candidates|(?:email|send)(?: me| us)? your cv|thesis topics|master(?:'s)? thesis|ph\.?d\.? positions?|doctoral positions?|post-?doc(?:toral)? positions?|post-?doc(?:toral)? fellowships?|research interns?|summer interns?|project associate|project assistant)\b|stellenausschreibung|offene stelle|stellenangebot|wir suchen|abschlussarbeiten|offre de th[eè]se|offres? de stage|poste ouvert|postes ouverts|nous recherchons|nous recrutons|candidatures? ouvertes?|convocatoria abierta|se busca|buscamos|plazas? disponibles?|vagas? abertas?|bolsas? de (?:doutorado|mestrado|p[oó]s)|posizioni aperte|cerchiamo|募集|招生|招聘|诚聘|모집|채용/i;

const DEGREE_CONTEXT_REGEX =
  /\b(?:ph\.?\s?d|int\.?-?ph\.?d|doctoral|doctorate|doctorant|doctorado|doutorado|dottorato|doktorand\w*|promotion|post-?doc\w*|master(?:'s)?|masterarbeit|mestrado|maestr[ií]a|m\.?sc\.?|m\.?tech\.?|jrf|srf|junior research fellow|senior research fellow|project associate|project assistant|research assistant|research intern|summer intern|intern(?:ship)?|faculty|assistant professor|tenure[- ]track)\b|th[eè]se|博士|硕士|碩士|修士|ポスドク|研究員|박사|석사/i;

const NEGATIVE_REGEX =
  /\b(?:no (?:current |currently )?(?:open |available |new )?(?:positions?|vacanc(?:y|ies)|openings?)|(?:not|(?:do|does|are|is|wo|ca)n['’]?t|cannot) (?:currently |presently |actively )?(?:have any |have |be )?(?:any )?(?:hiring|recruiting|accepting|taking|looking for|open positions?|openings?|vacanc(?:y|ies))|no longer (?:accepting|available|open|hiring|recruiting)|positions? (?:is |are |has been |have been )?(?:now |already )?(?:filled|closed)|(?:applications?|call|deadline) (?:is |are |has |have )?(?:now )?(?:closed|passed)|defended|congratulations|graduated|alumni|joined (?:our|the|my) (?:group|lab|team)|joins (?:our|the|us) |joins as|moved to|welcome (?:to (?:our|the|dr|prof)|aboard))\b|keine offenen stellen|aucun poste/i;

/** The subset of the above that talks about openings rather than people. */
const NO_OPENINGS_REGEX =
  /\b(?:no (?:current |currently )?(?:open |available |new )?(?:positions?|vacanc(?:y|ies)|openings?)|(?:not|(?:do|does|are|is|wo|ca)n['’]?t|cannot) (?:currently |presently |actively )?(?:have any |have )?(?:any )?(?:hiring|recruiting|accepting|open positions?|openings?)|no longer (?:accepting|available|open)|(?:filled|closed))\b/i;

/** Lines of a CV: "PhD in 1979", "PhD (2011)", "Thesis title: …", "his PhD". */
const BIOGRAPHY_REGEX =
  /\bthesis (?:topic|title)\s*:|\b(?:my|his|her) (?:ph\.?\s?d|doctora\w+|master|m\.?sc|post-?doc)/i;
const DEGREE_YEAR_REGEX =
  /\b(?:ph\.?\s?d|doctorate|m\.?sc|b\.?sc|master(?:'s)?(?: thesis)?|post-?doc\w*)\.?,?(?: degree)?\s*(?:in\s+|\(|,\s*)?((?:19|20)\d\d)\b/gi;

function isBiography(text: string, now: Date): boolean {
  if (BIOGRAPHY_REGEX.test(text)) return true;
  const years = Array.from(text.matchAll(DEGREE_YEAR_REGEX), (m) => Number(m[1]));
  return years.some((y) => y < now.getUTCFullYear() - 1);
}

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

/** Same-site links that look like a "join us" page, judged by URL or link text. */
function findRecruitmentLinks(html: string, pageUrl: string): string[] {
  let page: URL;
  try {
    page = new URL(pageUrl);
  } catch {
    return [];
  }
  let base = page;
  const baseHref = html.match(/<base\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
  if (baseHref) {
    try {
      base = new URL(baseHref, page);
    } catch {
      // keep the page's own address
    }
  }

  const found: string[] = [];
  const linkRegex =
    /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))[^>]*>([\s\S]{0,400}?)<\/a>/gi;
  for (const m of html.matchAll(linkRegex)) {
    const href = stripHtml(m[1] ?? m[2] ?? m[3] ?? "");
    if (!href || href.startsWith("#") || /^(mailto|javascript|tel|data):/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    url.hash = "";
    if (url.origin !== page.origin) continue;
    if (url.pathname === page.pathname && url.search === page.search) continue;
    if (/\.(pdf|docx?|pptx?|jpe?g|png|gif|svg|zip|css|js|xml)$/i.test(url.pathname)) continue;
    // Judge only the last part of the path: on joe.edu/joiner/~x/ every link
    // would otherwise match.
    const tail = url.pathname.replace(/\/+$/, "").split("/").pop() || "";
    const label = stripHtml(m[4]);
    if (!SUBPAGE_REGEX.test(`${safeDecode(tail)} ${url.search} ${label}`)) continue;
    if (!found.includes(url.href)) found.push(url.href);
    if (found.length >= 4) break;
  }
  return found;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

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
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/[\r\n]+/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<\/(p|div|li|dd|dt|h[1-6]|tr|section|article|title|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");

  const lines = blockSeparated
    .split("\n")
    .map((line) => stripHtml(line))
    .filter((line) => line.length >= 4);

  const text = lines.join("\n").slice(0, 40000);

  return {
    title,
    description,
    text,
    candidateLinks: findRecruitmentLinks(html, baseUrl),
  };
}

const MONTH_NAMES =
  "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec";

const DATE_PATTERNS: Array<{
  regex: RegExp;
  read: (m: RegExpMatchArray) => [year: string, month: string, day: string];
}> = [
  { regex: /\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g, read: (m) => [m[1], m[2], m[3]] },
  {
    regex: new RegExp(`\\b(${MONTH_NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)\\b`, "gi"),
    read: (m) => [m[3], MONTHS[m[1].toLowerCase()], m[2]],
  },
  {
    regex: new RegExp(
      `\\b(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s+(?:of\\s+)?(${MONTH_NAMES})\\.?,?\\s+(20\\d\\d)\\b`,
      "gi"
    ),
    read: (m) => [m[3], MONTHS[m[2].toLowerCase()], m[1]],
  },
  // 31.03.2027 is always day first. 03/04/2027 is ambiguous and left alone.
  { regex: /\b(\d{1,2})\.(\d{1,2})\.(20\d\d)\b/g, read: (m) => [m[3], m[2], m[1]] },
  { regex: /(20\d\d)\s*[年년]\s*(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일]/g, read: (m) => [m[1], m[2], m[3]] },
];

const DEADLINE_CUE =
  /deadline|apply (?:by|before)|applications? (?:by|before)|until|before|\bdue\b|clos(?:es|ing)|last date|no later than|\bbis\b|frist|avant|limite|hasta|fecha l[ií]mite|\bat[eé]\b|prazo|scadenza|entro|締切|截止|마감|まで|までに/i;

/** A date counts as the deadline only when the words around it say so. */
export function parseDeadlineFromText(text: string): string | null {
  const dates: Array<{ at: number; iso: string }> = [];
  for (const { regex, read } of DATE_PATTERNS) {
    for (const m of text.matchAll(regex)) {
      const [y, mo, d] = read(m);
      if (!mo) continue;
      const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
      if (!isIsoDate(iso)) continue;
      const before = text.slice(Math.max(0, m.index - 60), m.index);
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (DEADLINE_CUE.test(before) || /^\s*[([]?\s*(?:deadline|まで|締切|截止|마감|까지)/i.test(after)) {
        dates.push({ at: m.index, iso });
      }
    }
  }
  dates.sort((a, b) => a.at - b.at);
  return dates[0]?.iso ?? null;
}

/**
 * True when the only years in the text are in the past, e.g. "openings for
 * Fall 2022". Years describing history ("founded in 2019") do not count.
 */
function isOutdated(text: string, now: Date): boolean {
  const current = now.getUTCFullYear();
  const years: number[] = [];
  for (const m of text.matchAll(/\b(19[89]\d|20\d\d)\b/g)) {
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    if (
      /\b(?:founded|established|started|created|began|launched|born|since|from|est\.?|funded|award(?:ed)?|grant|published|inaugurated)\b[^.]*$/i.test(before) ||
      /(?:et al\.?,?|arxiv:|\()\s*$/i.test(before)
    ) {
      continue;
    }
    years.push(Number(m[1]));
  }
  return years.length > 0 && Math.max(...years) < current - 1;
}

function inferDegreeLevels(text: string): DegreeLevel[] {
  const postdoc = /\bpost-?doc|ポスドク|博士后|博士後|박사후/i.test(text);
  const phd =
    /\b(?:ph\.?\s?d|int\.?-?ph\.?d|doctoral|doctorate|doctorant|doctorado|doutorado|dottorato|doktorand\w*)\b|th[eè]se de doctorat|offre de th[eè]se|博士|박사/i.test(text);
  if (postdoc) {
    // "Postdoc; a PhD is required" is one opening. "PhD and postdoc" is two.
    const both =
      /\bph\.?\s?d\.?(?:\s+(?:students?|positions?|candidates?))?\s*(?:,|\/|&|and|or)\s*(?:an?\s+)?post-?doc/i.test(text) ||
      /\bpost-?doc\w*(?:\s+(?:fellows?|positions?|researchers?|scholars?))?\s*(?:,|\/|&|and|or)\s*(?:an?\s+)?ph\.?\s?d\.?\s+(?:students?|positions?|candidates?)/i.test(text);
    return both ? ["PhD", "PostDoc"] : ["PostDoc"];
  }
  if (phd) return ["PhD"];
  if (/\b(?:master(?:'s)?|masterarbeit|mestrado|maestr[ií]a|m\.?sc|m\.?tech)\b|硕士|碩士|修士|석사/i.test(text)) return ["Master"];
  if (/\b(?:jrf|srf|research fellow|project (?:associate|assistant)|research assistant|intern(?:ship)?s?)\b/i.test(text)) {
    return ["Research Assistant"];
  }
  // "I am accepting students. X is an Assistant Professor" is not a faculty job.
  if (/\b(?:accepting|recruiting|looking for|seeking|prospective) (?:\w+ ){0,2}students\b/i.test(text)) return ["PhD"];
  if (/\b(?:faculty|assistant professor|tenure[- ]track)\b/i.test(text)) return ["Faculty"];
  return ["Research Assistant"];
}

function inferSubfield(text: string, fallbackSubfield: string, field: string): string {
  // The keyword rules describe physics; "accelerator" means something else in CS.
  if (field !== "Physics") return fallbackSubfield;
  return SUBFIELD_RULES.find((rule) => rule.pattern.test(text))?.subfield ?? fallbackSubfield;
}

const hasCjk = (s: string) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);

const isOpening = (s: string) => HIRING_SIGNAL_REGEX.test(s) && DEGREE_CONTEXT_REGEX.test(s);

export function extractVacanciesFromText(
  text: string,
  sourceUrl: string,
  fallbackSubfield: string,
  options: { field?: string; now?: Date } = {}
): ExtractedVacancy[] {
  const now = options.now ?? new Date();
  const field = options.field ?? "Physics";
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 14 || (hasCjk(l) && l.length >= 6));

  const found: ExtractedVacancy[] = [];
  const seenDegrees = new Set<DegreeLevel>();

  for (let i = 0; i < lines.length && found.length < 3; i++) {
    const next = lines[i + 1] || "";
    // Use the next line only when this one needs it ("PhD" / "We are hiring").
    let evidence: string;
    if (isOpening(lines[i])) evidence = lines[i];
    else if (
      !isOpening(next) &&
      (HIRING_SIGNAL_REGEX.test(lines[i]) || DEGREE_CONTEXT_REGEX.test(lines[i])) &&
      isOpening(`${lines[i]} ${next}`)
    ) {
      evidence = `${lines[i]} ${next}`;
    } else continue;

    // "No open positions" may directly follow an "Open PhD positions" heading.
    if (NEGATIVE_REGEX.test(evidence)) continue;
    if (lines[i].length < 60 && NO_OPENINGS_REGEX.test(next)) continue;
    if (isOutdated(evidence, now) || isBiography(evidence, now)) continue;

    const context = [lines[i], next, lines[i + 2] || ""].join(" ");
    const deadline = parseDeadlineFromText(context);
    if (isExpired(deadline, now)) continue;

    const subfield = inferSubfield(evidence, fallbackSubfield, field);
    const hasFunding =
      /\b(?:fully funded|funded|stipend|fellowships?|scholarships?|salary|paid|dst|serb|csir|jrf|srf|anrf|tv-l|e13)\b/i.test(context);

    for (const degree of inferDegreeLevels(evidence)) {
      // One listing per level and page, which is also how they are stored.
      if (seenDegrees.has(degree)) continue;
      seenDegrees.add(degree);
      const ownTitle =
        lines[i].length <= 120 && HIRING_SIGNAL_REGEX.test(lines[i]) && DEGREE_CONTEXT_REGEX.test(lines[i]);
      found.push({
        title: ownTitle ? lines[i] : `${degree} position in ${subfield}`,
        degree_level: degree,
        subfield,
        description: [lines[i], next].join(" ").trim().slice(0, 600),
        funding_info: hasFunding ? "Funding is mentioned on the lab page" : null,
        deadline,
        source_url: sourceUrl,
      });
    }
  }

  return found;
}

/** Lines that change on every visit: counters, clocks, copyright years. */
const NOISE_LINE =
  /visitors?|page views|hits?:|last (?:updated|modified)|copyright|©|cookie|all rights reserved|^\W*\d[\d\s:.,/-]*$/i;

function comparableLines(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (NOISE_LINE.test(line)) continue;
    const key = line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (key.length >= (hasCjk(key) ? 4 : 12)) out.set(key, line);
  }
  return out;
}

/** Text used for the page hash, without the parts that change by themselves. */
export function comparableText(text: string): string {
  return Array.from(comparableLines(text).keys()).sort().join("\n");
}

/** Lines that are new on the page, in page order. */
export function findAddedLines(previous: string, current: string): string[] {
  const before = comparableLines(previous);
  return Array.from(comparableLines(current))
    .filter(([key]) => !before.has(key))
    .map(([, line]) => line);
}
