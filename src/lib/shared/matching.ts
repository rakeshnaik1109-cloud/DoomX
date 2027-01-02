/**
 * Ranks people or openings by a free-text description of someone's interests.
 * Plain word statistics: runs in the browser, and nothing typed leaves it.
 */

const STOP_WORDS = new Set(
  "a an and are as at be by for from has have i in interested interest into is it like me my of on or our research study the their these this to using want we with within work working field area areas topics professor phd postdoc group lab".split(
    " "
  )
);

const ABBREVIATIONS: Record<string, string> = {
  ai: "artificial intelligence",
  ml: "machine learning",
  nlp: "natural language processing",
  cv: "computer vision",
  hci: "human computer interaction",
  qft: "quantum field theory",
  qed: "quantum electrodynamics",
  amo: "atomic molecular optical",
  cfd: "computational fluid dynamics",
  dft: "density functional theory",
  gw: "gravitational waves",
  hep: "high energy particle physics",
  cmb: "cosmic microwave background",
  pde: "partial differential equations",
};

/** Folds the commonest English endings so "lasers" finds "laser". */
function stem(word: string): string {
  if (word.length <= 4) return word;
  return word
    .replace(/olog(?:y|ies|ical|ically|ists?)$/, "olog")
    .replace(/ies$/, "y")
    .replace(/(ss|us|is)$|s$/, "$1")
    .replace(/(?:ical|ic|ing|al)$/, "");
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().normalize("NFKD").match(/[\p{L}\p{N}]+/gu) ?? [])
    .flatMap((w) => (ABBREVIATIONS[w] ? [w, ...ABBREVIATIONS[w].split(" ")] : [w]))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .map(stem);
}

export interface MatchDocument {
  id: string;
  /** Parts with their weight, e.g. subfields count more than a summary. */
  parts: Array<[text: string, weight: number]>;
}

export interface Match {
  /** 0 to 100: how much of the description this document covers. */
  score: number;
  terms: string[];
}

export function createMatcher(documents: MatchDocument[]) {
  const index = new Map<string, Map<string, number>>();
  for (const doc of documents) {
    for (const [text, weight] of doc.parts) {
      for (const token of new Set(tokenize(text))) {
        let postings = index.get(token);
        if (!postings) index.set(token, (postings = new Map()));
        postings.set(doc.id, Math.max(weight, postings.get(doc.id) ?? 0));
      }
    }
  }

  return function match(interests: string): Map<string, Match> {
    const words = new Map<string, string>();
    for (const raw of interests.match(/[\p{L}\p{N}]+/gu) ?? []) {
      for (const token of tokenize(raw)) if (!words.has(token)) words.set(token, raw.toLowerCase());
    }
    const results = new Map<string, Match>();
    let total = 0;
    for (const [token, raw] of words) {
      const postings = index.get(token);
      // Rare words say more about a person than common ones. Unknown words
      // count as rare, so a poor match does not look like a perfect one.
      const rarity = Math.log(1 + documents.length / (1 + (postings?.size ?? 0)));
      total += rarity;
      for (const [id, weight] of postings ?? []) {
        const entry = results.get(id) ?? { score: 0, terms: [] };
        entry.score += rarity * weight;
        if (!entry.terms.includes(raw)) entry.terms.push(raw);
        results.set(id, entry);
      }
    }
    for (const entry of results.values()) {
      entry.score = Math.min(100, Math.max(1, Math.round((entry.score / total) * 100)));
    }
    return results;
  };
}
