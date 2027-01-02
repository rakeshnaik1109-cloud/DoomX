/** Finds the field of a researcher from their department and keywords. */

type Rule = [subfield: string, pattern: RegExp];

const FIELDS: Array<{ field: string; department: RegExp; topics: RegExp; subfields: Rule[] }> = [
  {
    field: "Physics",
    department: /\bphysics\b|\bphysik|\bf[ií]sica\b|\bphysique|astronom|astrophys|物理|天文/i,
    topics: /physics|quantum|photon|optic|laser|superconduct|magnet|semiconductor|spintronic|cosmolog|astro|galax|neutrino|particle|plasma|gravitation|condensed matter|物理|量子|磁|超伝導|宇宙/i,
    subfields: [
      ["Condensed Matter & Materials", /condensed|superconduct|magnet|semiconductor|spintronic|solid state|超伝導|磁/i],
      ["Astrophysics & Cosmology", /astro|cosmolog|galax|stellar|宇宙|天文/i],
      ["Quantum Information & Computing", /quantum (?:info|comput|technolog|communication)|量子情報/i],
      ["High Energy & Particle Physics", /particle physics|high[- ]energy|neutrino|collider|string theory|素粒子/i],
      ["Optics, Photonics & Lasers", /optic|photon|laser|spectroscop|光/i],
      ["Nuclear & Hadronic Physics", /nuclear|hadron|原子核/i],
      ["Plasma & Accelerator Physics", /plasma|fusion|accelerator|プラズマ/i],
      ["Gravitational & Relativistic Physics", /gravitation|relativity|重力/i],
      ["Biophysics & Soft Matter", /biophys|soft matter|polymer physics|生物物理/i],
    ],
  },
  {
    field: "Computer Science",
    department: /comput(?:er|ing|ational) (?:science|engineering)|\bcomputing\b|informatics|informatik|inform[aá]tica|informatique|information (?:science|technolog|engineering|system|and communication)|software|artificial intelligence|情報|計算機/i,
    topics: /machine learning|deep learning|artificial intelligence|algorithm|software|comput(?:er|ing)|robot|data (?:mining|science|base)|neural network|natural language|cryptograph|security|human[- ]computer|機械学習|人工知能|情報|ロボット/i,
    subfields: [
      ["Artificial Intelligence & Machine Learning", /machine learning|deep learning|artificial intell|natural language|data mining|機械学習|人工知能/i],
      ["Computer Vision & Robotics", /\bvision|robot|image processing|graphics|ロボット|画像/i],
      ["Cryptography & Security", /cryptograph|security|privacy|暗号/i],
      ["Systems & Distributed Computing", /distributed|operating system|network|cloud|database|high performance|architecture|software/i],
      ["Human-Computer Interaction", /human[- ]computer|interaction|visuali[sz]ation|virtual reality|ubiquitous/i],
      ["Algorithms & Complexity Theory", /algorithm|complexity|theoretical computer|logic|^theory$/i],
    ],
  },
  {
    field: "Chemistry",
    department: /chemi(?:stry|cal)|chemie|qu[ií]mica|chimie|chimica|materials? (?:science|engineering)|化学|材料/i,
    topics: /chemi|cataly|synthesis|polymer|electrochem|batter(?:y|ies)|nanomaterial|molecul|crystal|spectroscop|化学|触媒|高分子|電池/i,
    subfields: [
      ["Catalysis & Materials Chemistry", /cataly|material|nano|polymer|inorganic|触媒|材料|高分子/i],
      ["Organic & Medicinal Chemistry", /organic|medicinal|natural product|synthe|有機/i],
      ["Electrochemistry & Clean Energy", /electrochem|batter|fuel cell|solar cell|hydrogen|電池|電気化学/i],
      ["Computational & Quantum Chemistry", /computational chem|quantum chem|theoretical chem|molecular dynamics|理論化学/i],
      ["Analytical & Physical Chemistry", /analytical|physical chem|spectroscop|分析|物理化学/i],
    ],
  },
  {
    field: "Mathematics",
    department: /mathemati|mathematik|matem[aá]tica|math[eé]matiques|statistics|数学|数理/i,
    topics: /mathemati|algebra|geometr|topolog|number theory|differential equation|probabilit|statistic|combinatori|representation theory|functional analysis|stochastic|numerical analysis|数学|代数|幾何|解析学|確率/i,
    subfields: [
      ["Pure Mathematics & Algebra", /algebra|number theory|representation|combinatori|代数|整数論/i],
      ["Geometry & Topology", /geometr|topolog|manifold|幾何/i],
      ["Partial Differential Equations", /differential equation|functional analysis|harmonic analysis|方程式/i],
      ["Probability & Statistics", /probabilit|statisti|stochastic|確率|統計/i],
      ["Applied & Computational Math", /applied math|numerical|mathematical model|optimi[sz]ation|応用数学/i],
    ],
  },
  {
    field: "Earth & Climate Science",
    department: /earth|geolog|geoscien|geophys|oceanograph|atmospher|meteorolog|climate|地球|地質|海洋|気象/i,
    topics: /climate|atmospher|ocean|seismolog|earthquake|geolog|geochem|volcan|hydrolog|meteorolog|glaci|paleo|地震|気候|海洋|火山|地質/i,
    subfields: [
      ["Climate Modeling & Atmospheric Science", /climate|atmospher|meteorolog|気候|気象/i],
      ["Geophysics & Seismology", /geophys|seismo|earthquake|volcan|tectonic|地震|火山/i],
      ["Oceanography & Marine Science", /ocean|marine|海洋/i],
      ["Geochemistry & Planetary Science", /geochem|planet|mineral|petrolog|地球化学|惑星/i],
    ],
  },
  {
    field: "Biology & Life Sciences",
    department: /biolog|life science|bioscien|biochem|genetic|neuroscien|ecolog|zoolog|botan|microbio|plant science|biotechnolog|agricultur|生物|生命|農/i,
    topics: /biolog|gene(?:tic|omic|\b)|protein|\bcells?\b|neuro|brain|evolution|ecolog|microb|plant|enzyme|immun|stem cell|biodivers|bioinformatic|biochem|生物|遺伝|細胞|神経|進化|生態|植物/i,
    subfields: [
      ["Molecular & Cell Biology", /molecular biology|cell|protein|biochem|細胞|分子/i],
      ["Neuroscience & Neural Circuits", /neuro|brain|神経|脳/i],
      ["Genomics & Bioinformatics", /genom|bioinformatic|genetic|遺伝|ゲノム/i],
      ["Ecology & Evolutionary Biology", /ecolog|evolution|biodivers|phylogen|plant|生態|進化|植物/i],
      ["Structural Biology & Cryo-EM", /structural biology|cryo|crystallograph|構造生物/i],
      ["Synthetic Biology", /synthetic biology|metabolic engineering|biotechnolog/i],
    ],
  },
];

const OUTSIDE =
  /\blaw\b|economic|business|management|history|philosoph|literature|linguist|education|sociolog|politic|psycholog|nursing|surgery|dentist|dental|clinical|obstetric|gyn[a]?ecolog|cardiolog|agribusiness|medicine|medical|hospital|public health|pharmac|architecture|arts?\b|music|theolog|sport|法学|経済|経営|文学|教育|看護|医|歯|薬/i;

export function classifyResearcher(
  department: string | null,
  keywords: string[],
  /** Topics needed when the department does not settle it. */
  enough = 2
): { field: string; subfield: string | null } | null {
  const dept = department ?? "";
  let best: { spec: (typeof FIELDS)[number]; score: number } | null = null;
  for (const spec of FIELDS) {
    const score =
      (spec.department.test(dept) ? 3 : 0) + keywords.filter((k) => spec.topics.test(k)).length;
    if (score > (best?.score ?? 0)) best = { spec, score };
  }
  if (!best) return null;
  const named = best.spec.department.test(dept);
  // One stray keyword does not make a lawyer a computer scientist.
  if (!named && (OUTSIDE.test(dept) || best.score < enough)) return null;
  return { field: best.spec.field, subfield: subfieldOf(best.spec.field, keywords, dept) };
}

export function subfieldOf(field: string, keywords: string[], department = ""): string | null {
  const spec = FIELDS.find((f) => f.field === field);
  if (!spec) return null;
  const text = `${keywords.join(" ; ")} ; ${department}`;
  const ranked = spec.subfields
    .map(([name, pattern]) => ({
      name,
      hits: keywords.filter((k) => pattern.test(k)).length * 2 + (pattern.test(text) ? 1 : 0),
    }))
    .sort((a, b) => b.hits - a.hits);
  return ranked[0].hits ? ranked[0].name : null;
}
