import { isDirectFacultyOrLabUrl, stripHtml } from "../physics-taxonomy";
import {
  fetchText,
  INSTITUTES,
  type InstituteSpec,
  mapConcurrent,
  mergeAndSaveIndiaSnapshot,
  normalizeEmail,
  normalizeTitle,
  type ParsedFaculty,
  scrapeIISERMohaliAll,
  scrapeIISERPuneDept,
  scrapeIISERTVMDept,
  scrapeIITBHUDept,
  scrapeIITRDept,
  scrapeNITCDept,
  toTitleCase,
  upsertIndiaFacultyBatch,
} from "./india-physics";

function decodeHtmlEntitiesOnly(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function mapCsTopicToSubfield(text: string): string {
  if (/crypt|security|privacy|blockchain/i.test(text)) return "Cryptography & Security";
  if (/vision|robot|image|graphics/i.test(text)) return "Computer Vision & Robotics";
  if (/system|distribut|network|os|compiler|architecture|database/i.test(text)) {
    return "Systems & Distributed Computing";
  }
  if (/algorithm|complexity|theory|graph|combinator|logic/i.test(text)) {
    return "Algorithms & Complexity Theory";
  }
  if (/hci|human|interaction|ui/i.test(text)) return "Human-Computer Interaction";
  return "Artificial Intelligence & Machine Learning";
}

function mapChemTopicToSubfield(text: string): string {
  if (/comput|quant|theor|simulation|spectroscop|ultrafast/i.test(text)) {
    return "Computational & Quantum Chemistry";
  }
  if (/cataly|material|polymer|nano|inorganic|organometallic/i.test(text)) {
    return "Catalysis & Materials Chemistry";
  }
  if (/electro|battery|energy|solar|fuel/i.test(text)) {
    return "Electrochemistry & Clean Energy";
  }
  if (/analyt|physical|surface|kinetics/i.test(text)) {
    return "Analytical & Physical Chemistry";
  }
  return "Organic & Medicinal Chemistry";
}

function mapMathTopicToSubfield(text: string): string {
  if (/probab|statist|stochast|random/i.test(text)) return "Probability & Statistics";
  if (/pde|differential equation|analysis|harmonic|functional/i.test(text)) {
    return "Partial Differential Equations";
  }
  if (/geomet|topolog|manifold|knot/i.test(text)) return "Geometry & Topology";
  if (/applied|comput|numeric|fluid|optimization/i.test(text)) {
    return "Applied & Computational Math";
  }
  return "Pure Mathematics & Algebra";
}

async function scrapeIIScCSA(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.csa.iisc.ac.in/people-all/faculty/");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="peoplebox">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["']([^"']+)["']/i);
    const nameMatch = card.match(/<div class="name">([\s\S]*?)<\/div>/i);
    const emailMatch = card.match(/<div class="email">([\s\S]*?)<\/div>/i);
    if (!linkMatch || !nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const labUrl = linkMatch[1].trim();
    results.push({
      name,
      title: "Professor",
      email: normalizeEmail(stripHtml(emailMatch?.[1] || "")),
      facultyUrl: labUrl,
      labUrl,
      researchTopics: null,
      subfield: "Artificial Intelligence & Machine Learning",
      field: "Computer Science",
    });
  }
  return results;
}

async function scrapeIIScIPC(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://ipc.iisc.ac.in/faculty/");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split(/<li class="one_quarter(?:\s+first)?">/i).slice(1);
  for (const card of cards) {
    const nameMatch = card.match(/<b>([\s\S]*?)<\/b>/i);
    const topicMatch = card.match(/<p class="nospace">([\s\S]*?)<\/p>/i);
    const emailMatch = card.match(/fa-envelope[^>]*><\/i>\s*([^<\s]+)<i[^>]*fa-at[^>]*><\/i>\s*([^<\s/]+)/i);
    const facMatch = card.match(/<a[^>]+href=["']([^"']+)["'][^>]*>\s*Faculty page/i);
    const grpMatch = card.match(/<a[^>]+href=["']([^"']+)["'][^>]*>\s*Group webpage/i);
    if (!nameMatch) continue;
    const rawName = stripHtml(nameMatch[1]).replace(/\(Chair\)/i, "").trim();
    const name = toTitleCase(rawName);
    if (!name || name.length < 2 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = facMatch
      ? new URL(facMatch[1].trim(), "https://ipc.iisc.ac.in/").href
      : "https://ipc.iisc.ac.in/faculty/";
    const grpUrl = grpMatch
      ? new URL(grpMatch[1].trim(), "https://ipc.iisc.ac.in/").href
      : facUrl;
    const email = emailMatch ? normalizeEmail(`${emailMatch[1]}@${emailMatch[2]}`) : null;
    const topics = stripHtml(topicMatch?.[1] || "");
    results.push({
      name,
      title: "Professor",
      email,
      facultyUrl: facUrl,
      labUrl: grpUrl,
      researchTopics: topics || null,
      subfield: mapChemTopicToSubfield(topics),
      field: "Chemistry",
    });
  }
  return results;
}

async function scrapeIIScMath(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://math.iisc.ac.in/faculty.html");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const rows = html.split(/<div class="col-md-10"\s+id="/i).slice(1);
  for (const row of rows) {
    const idMatch = row.match(/^([^"']+)"/i);
    const linkMatch = row.match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const areaMatch = row.match(/<strong>\s*Research areas\s*:\s*<\/strong>([\s\S]*?)<\/div>/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const labUrl = new URL(linkMatch[1].trim(), "https://math.iisc.ac.in/").href;
    const emailId = idMatch?.[1]?.trim();
    const email = emailId && /^[a-z0-9._-]+$/i.test(emailId) ? `${emailId}@iisc.ac.in` : null;
    const topics = stripHtml(areaMatch?.[1] || "");
    results.push({
      name,
      title: "Professor",
      email,
      facultyUrl: labUrl,
      labUrl,
      researchTopics: topics || null,
      subfield: mapMathTopicToSubfield(topics),
      field: "Mathematics",
    });
  }
  return results;
}

async function scrapeIITMCS(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.cse.iitm.ac.in/outerfaculty.php");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const chunks = html.split("data-mail=").slice(1);
  for (const chunk of chunks) {
    const mailMatch = chunk.match(/^["']([^"']+)["']/);
    const resMatch = chunk.match(/data-resrch=["']([^"']*)["']/);
    const persMatch = chunk.match(/data-personallink=["']([^"']*)["']/);
    const profMatch = chunk.match(/data-profile-link=["']([^"']*)["']/);
    const nameMatch = profMatch?.[1]?.match(/fname=([^&"']+)/i);
    const titleMatch = chunk.match(/<span class="prof">([\s\S]*?)<\/span>/i);
    const rawName = nameMatch
      ? decodeURIComponent(nameMatch[1].replace(/\+/g, " "))
      : "";
    const name = toTitleCase(rawName);
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = profMatch?.[1]
      ? `https://www.cse.iitm.ac.in/${profMatch[1].trim()}`
      : "https://www.cse.iitm.ac.in/outerfaculty.php";
    const personal = persMatch?.[1]?.trim();
    const labUrl =
      personal && isDirectFacultyOrLabUrl(personal) ? personal : profileUrl;
    const topics = stripHtml(resMatch?.[1] || "");
    results.push({
      name,
      title: normalizeTitle(titleMatch?.[1] || "Professor"),
      email: normalizeEmail(mailMatch?.[1] || ""),
      facultyUrl: profileUrl,
      labUrl,
      researchTopics: topics || null,
      subfield: mapCsTopicToSubfield(topics),
      field: "Computer Science",
    });
  }
  return results;
}

async function scrapeIITMChem(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://chem.iitm.ac.in/faculty.php");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="alumni-card').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/href=["'](faculty-inner\.php\?id=\d+)["']/i);
    const nameMatch = card.match(/<h6 class="name">([\s\S]*?)<\/h6>/i);
    const roleMatch = card.match(/<p class="role">([\s\S]*?)<\/p>/i);
    const emailMatch = card.match(/<p class="email">([\s\S]*?)<\/p>/i);
    if (!linkMatch || !nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]).replace(/^(?:DR\.|PROF\.?)\s*/i, ""));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `https://chem.iitm.ac.in/${linkMatch[1].trim()}`;
    results.push({
      name,
      title: normalizeTitle(roleMatch?.[1] || "Professor"),
      email: normalizeEmail(stripHtml(emailMatch?.[1] || "")),
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "Catalysis & Materials Chemistry",
      field: "Chemistry",
    });
  }
  return results;
}

async function scrapeIITMOuterCards(
  baseUrl: string,
  field: string,
  defaultSubfield: string
): Promise<ParsedFaculty[]> {
  const html = await fetchText(`${baseUrl}/outerfaculty.php`);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="card-container">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/href=["'](innerfaculty\.php\?fname=[^"']+)["']/i);
    const titleMatch = card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const profSpans = [...card.matchAll(/<span class="prof"[^>]*>([\s\S]*?)<\/span>/gi)].map(
      (x) => stripHtml(x[1])
    );
    if (!linkMatch) continue;
    const fnameRaw = linkMatch[1].split("fname=")[1] || "";
    const name = toTitleCase(
      stripHtml(titleMatch?.[1] || "") ||
        decodeURIComponent(fnameRaw.replace(/\+/g, " "))
    );
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const profileUrl = `${baseUrl}/${linkMatch[1].trim()}`;
    const rank = profSpans.find((s) => /professor|chair|head/i.test(s)) || "Professor";
    const topics = profSpans.filter((s) => !/professor|chair|head/i.test(s)).join("; ");
    results.push({
      name,
      title: normalizeTitle(rank),
      email: null,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: topics || null,
      subfield: field === "Mathematics" ? mapMathTopicToSubfield(topics) : defaultSubfield,
      field,
    });
  }
  return results;
}

async function scrapeIITKCS(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.cse.iitk.ac.in/pages/Faculty.html");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const regex =
    /<a[^>]+href=["'](https?:\/\/[^"']+|[^"']+\.html)["'][^>]*>\s*<div class="col-md-6[^"]*team-grid[^"]*">([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const body = m[2];
    const nameMatch = body.match(/<h5>([\s\S]*?)<\/h5>/i);
    const handleMatch = body.match(/<h6>\s*\(([^)]+)\)\s*<\/h6>/i);
    const ps = [...body.matchAll(/<p>([\s\S]*?)<\/p>/gi)].map((x) => stripHtml(x[1]));
    if (!nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const labUrl = new URL(m[1].trim(), "https://www.cse.iitk.ac.in/pages/").href;
    const rank = ps.find((p) => /professor/i.test(p)) || "Professor";
    const topics = ps.filter((p) => p && !/professor|fellow|\+91/i.test(p)).slice(-1)[0] || "";
    const handle = handleMatch?.[1]?.trim();
    results.push({
      name,
      title: normalizeTitle(rank),
      email: handle ? `${handle}@cse.iitk.ac.in` : null,
      facultyUrl: labUrl,
      labUrl,
      researchTopics: topics || null,
      subfield: mapCsTopicToSubfield(topics),
      field: "Computer Science",
    });
  }
  return results;
}

async function scrapeIITKChem(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.iitk.ac.in/chm/index.php/faculty-directory");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  let currentRank = "Professor";
  const rows = html.split("<tr>").slice(1);
  for (const row of rows) {
    const headingMatch = row.match(/colspan=["']4["'][^>]*>([\s\S]*?)<\/td>/i);
    if (headingMatch) {
      currentRank = normalizeTitle(stripHtml(headingMatch[1]));
      continue;
    }
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => x[1]);
    if (tds.length < 2) continue;
    const linkMatch = tds[0].match(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const name = toTitleCase(stripHtml(linkMatch ? linkMatch[2] : tds[0]));
    if (!name || name.length < 3 || /^name$/i.test(name) || seen.has(name)) continue;
    seen.add(name);
    const addyMatch = tds[1].match(/addy_text\d+\s*=\s*([^;]+);/);
    let email: string | null = null;
    if (addyMatch) {
      const joined = addyMatch[1].replace(/['"\s+]/g, "");
      email = normalizeEmail(decodeHtmlEntitiesOnly(joined));
    }
    const profileUrl = linkMatch
      ? new URL(linkMatch[1].trim(), "https://www.iitk.ac.in").href
      : `https://www.iitk.ac.in/chm/index.php/faculty-directory#${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    results.push({
      name,
      title: currentRank,
      email,
      facultyUrl: profileUrl,
      labUrl: profileUrl,
      researchTopics: null,
      subfield: "Catalysis & Materials Chemistry",
      field: "Chemistry",
    });
  }
  return results;
}

async function scrapeIITDChem(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://chemistry.iitd.ac.in/faculty");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<article class="person"').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<h3>\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    const roleMatch = [...card.matchAll(/<p class="role">([\s\S]*?)<\/p>/gi)].map((x) =>
      stripHtml(x[1])
    );
    const emailMatch = card.match(/mailto:([^"']+)/i);
    const webMatch = card.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>[^<]*Web page/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    const rank = roleMatch.find((r) => /professor/i.test(r)) || "Professor";
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const facUrl = linkMatch[1].trim();
    const labUrl = webMatch?.[1]?.trim() || facUrl;
    results.push({
      name,
      title: normalizeTitle(rank),
      email: normalizeEmail(emailMatch?.[1]),
      facultyUrl: facUrl,
      labUrl,
      researchTopics: null,
      subfield: "Catalysis & Materials Chemistry",
      field: "Chemistry",
    });
  }
  return results;
}

async function scrapeIITBChem(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.chem.iitb.ac.in/people");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const regex =
    /<a[^>]+href=["'](\/facultyuserview\/[^"']+)["'][^>]*>\s*<div>\s*<p>([\s\S]*?)<\/p>\s*<\/div>\s*<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const name = toTitleCase(stripHtml(m[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const facUrl = `https://www.chem.iitb.ac.in${m[1].trim()}`;
    results.push({
      name,
      title: "Professor",
      email: null,
      facultyUrl: facUrl,
      labUrl: facUrl,
      researchTopics: null,
      subfield: "Catalysis & Materials Chemistry",
      field: "Chemistry",
    });
  }
  return results;
}

async function scrapeIITBMath(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.math.iitb.ac.in/People/faculty.php");
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const blocks = html.split('<div class="col-md-8 col-sm-8 col-xs-12">').slice(1);
  for (const blk of blocks) {
    const linkMatch = blk.match(/<h4>\s*<b>\s*<a[^>]+href=\s*["']?([^\s"'>]+)["']?[^>]*>([\s\S]*?)<\/a>/i);
    const rankMatch = blk.match(/<h4>\s*<small>\s*<b>([\s\S]*?)<\/b>/i);
    const emailMatch = blk.match(/Email\s*<\/b>\s*([^<\n]+)/i);
    if (!linkMatch) continue;
    const name = toTitleCase(stripHtml(linkMatch[2]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const labUrl = new URL(linkMatch[1].trim(), "https://www.math.iitb.ac.in/People/").href;
    results.push({
      name,
      title: normalizeTitle(rankMatch?.[1] || "Professor"),
      email: normalizeEmail(stripHtml(emailMatch?.[1] || "")),
      facultyUrl: labUrl,
      labUrl,
      researchTopics: null,
      subfield: "Pure Mathematics & Algebra",
      field: "Mathematics",
    });
  }
  return results;
}

export async function syncIndianStemFaculty(): Promise<{
  professorsAdded: number;
  institutesScraped: number;
}> {
  const iisermAll = await scrapeIISERMohaliAll();
  const iisermNonPhys = iisermAll.filter((p) => p.deptCode !== "DPS");

  const jobs: Array<[InstituteSpec, () => Promise<ParsedFaculty[]>]> = [
    // Computer Science
    [INSTITUTES.iisc, scrapeIIScCSA],
    [INSTITUTES.iitm, scrapeIITMCS],
    [INSTITUTES.iitk, scrapeIITKCS],
    [
      INSTITUTES.iitbhu,
      () =>
        scrapeIITBHUDept(
          "cse",
          "Computer Science",
          "Artificial Intelligence & Machine Learning"
        ),
    ],
    [
      INSTITUTES.iisertvm,
      () =>
        scrapeIISERTVMDept(
          "datascience",
          "Computer Science",
          "Artificial Intelligence & Machine Learning"
        ),
    ],
    // Chemistry
    [INSTITUTES.iisc, scrapeIIScIPC],
    [INSTITUTES.iitm, scrapeIITMChem],
    [INSTITUTES.iitd, scrapeIITDChem],
    [INSTITUTES.iitb, scrapeIITBChem],
    [INSTITUTES.iitk, scrapeIITKChem],
    [
      INSTITUTES.iitr,
      () =>
        scrapeIITRDept(
          "Chemistry Department",
          "Chemistry",
          "Catalysis & Materials Chemistry"
        ),
    ],
    [
      INSTITUTES.iitbhu,
      () =>
        scrapeIITBHUDept("chy", "Chemistry", "Organic & Medicinal Chemistry"),
    ],
    [
      INSTITUTES.iiserp,
      () =>
        scrapeIISERPuneDept(
          "chemistry",
          "Chemistry",
          "Catalysis & Materials Chemistry"
        ),
    ],
    [
      INSTITUTES.iisertvm,
      () =>
        scrapeIISERTVMDept(
          "chemistry",
          "Chemistry",
          "Organic & Medicinal Chemistry"
        ),
    ],
    // Biology & Life Sciences
    [
      INSTITUTES.iitm,
      () =>
        scrapeIITMOuterCards(
          "https://biotech.iitm.ac.in",
          "Biology & Life Sciences",
          "Molecular & Cell Biology"
        ),
    ],
    [
      INSTITUTES.iitr,
      () =>
        scrapeIITRDept(
          "Biosciences and Bioengineering Department",
          "Biology & Life Sciences",
          "Molecular & Cell Biology"
        ),
    ],
    [
      INSTITUTES.iiserp,
      () =>
        scrapeIISERPuneDept(
          "biology",
          "Biology & Life Sciences",
          "Molecular & Cell Biology"
        ),
    ],
    [
      INSTITUTES.iisertvm,
      () =>
        scrapeIISERTVMDept(
          "biology",
          "Biology & Life Sciences",
          "Molecular & Cell Biology"
        ),
    ],
    // Mathematics
    [INSTITUTES.iisc, scrapeIIScMath],
    [
      INSTITUTES.iitm,
      () =>
        scrapeIITMOuterCards(
          "https://math.iitm.ac.in",
          "Mathematics",
          "Pure Mathematics & Algebra"
        ),
    ],
    [INSTITUTES.iitb, scrapeIITBMath],
    [
      INSTITUTES.iitr,
      () =>
        scrapeIITRDept(
          "Mathematics Department",
          "Mathematics",
          "Applied & Computational Math"
        ),
    ],
    [
      INSTITUTES.iitbhu,
      () => scrapeIITBHUDept("mat", "Mathematics", "Pure Mathematics & Algebra"),
    ],
    [
      INSTITUTES.iiserp,
      () =>
        scrapeIISERPuneDept(
          "mathematics",
          "Mathematics",
          "Pure Mathematics & Algebra"
        ),
    ],
    [
      INSTITUTES.iisertvm,
      () =>
        scrapeIISERTVMDept(
          "mathematics",
          "Mathematics",
          "Pure Mathematics & Algebra"
        ),
    ],
    // Earth & Climate Science
    [
      INSTITUTES.iitr,
      () =>
        scrapeIITRDept(
          "Earth Sciences Department",
          "Earth & Climate Science",
          "Geophysics & Seismology"
        ),
    ],
    [
      INSTITUTES.iiserp,
      () =>
        scrapeIISERPuneDept(
          "earth-and-climate-science",
          "Earth & Climate Science",
          "Climate Modeling & Atmospheric Science"
        ),
    ],
    [
      INSTITUTES.iisertvm,
      () =>
        scrapeIISERTVMDept(
          "earthscience",
          "Earth & Climate Science",
          "Climate Modeling & Atmospheric Science"
        ),
    ],
    // IISER Mohali Biology, Chemistry, Math, Earth Science (separate field keys for clean snapshot fallback)
    [INSTITUTES.iiserm, async () => iisermNonPhys.filter((p) => p.deptCode === "DBS")],
    [INSTITUTES.iiserm, async () => iisermNonPhys.filter((p) => p.deptCode === "DCS")],
    [INSTITUTES.iiserm, async () => iisermNonPhys.filter((p) => p.deptCode === "DMS")],
    [INSTITUTES.iiserm, async () => iisermNonPhys.filter((p) => p.deptCode === "EES")],
    // IIT Guwahati CSE & NIT Calicut CSE
    [INSTITUTES.iitg, scrapeIITGCSE],
    [
      INSTITUTES.nitc,
      () =>
        scrapeNITCDept(
          "computer-science-and-engineering",
          "Computer Science",
          "Artificial Intelligence & Machine Learning"
        ),
    ],
  ];

  const batches = await mapConcurrent(jobs, 6, async ([inst, fn]) => ({
    inst,
    list: await fn(),
  }));

  const merged = mergeAndSaveIndiaSnapshot("stem", batches);
  return upsertIndiaFacultyBatch("Chemistry", merged, "in-stem");
}

async function scrapeIITGCSE(): Promise<ParsedFaculty[]> {
  const html = await fetchText("https://www.iitg.ac.in/cse/faculty.php", 16000, 1);
  if (!html) return [];
  const results: ParsedFaculty[] = [];
  const seen = new Set<string>();
  const cards = html.split('<div class="service-item">').slice(1);
  for (const card of cards) {
    const linkMatch = card.match(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>\s*<img/i);
    const nameMatch = card.match(/<h4[^>]*>([\s\S]*?)<\/h4>/i);
    const rankMatch = card.match(/<\/h4>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
    const interestMatch = card.match(/Research Interest:[^<]*<\/strong>([\s\S]*?)<\/p>/i);
    const emailMatch = card.match(/Email:[^<]*<\/strong>([\s\S]*?)(?:<br|<\/p>)/i);
    if (!nameMatch) continue;
    const name = toTitleCase(stripHtml(nameMatch[1]));
    if (!name || name.length < 3 || seen.has(name)) continue;
    seen.add(name);
    const email = normalizeEmail(stripHtml(emailMatch?.[1] || ""));
    const topics = stripHtml(interestMatch?.[1] || "").slice(0, 320);
    const labUrl = linkMatch?.[1]?.trim() || `https://www.iitg.ac.in/cse/faculty.php#${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    results.push({
      name,
      title: normalizeTitle(rankMatch?.[1] || "Professor"),
      email,
      facultyUrl: labUrl,
      labUrl,
      researchTopics: topics || null,
      subfield: mapCsTopicToSubfield(topics),
      field: "Computer Science",
    });
  }
  return results;
}
