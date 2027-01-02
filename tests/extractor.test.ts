import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  comparableText,
  extractHtmlMetadataAndText,
  extractVacanciesFromText,
  findAddedLines,
  parseDeadlineFromText,
} from "../src/lib/crawler/extractor";
import { stripHtml } from "../src/lib/physics-taxonomy";

const now = new Date("2027-01-02T12:00:00Z");
const find = (text: string, field = "Physics") =>
  extractVacanciesFromText(text, "https://x.edu/", "Fallback", { now, field });
const levels = (text: string) => find(text).map((v) => v.degree_level);

describe("recruitment links", () => {
  const links = (html: string, url: string) => extractHtmlMetadataAndText(html, url).candidateLinks;

  it("resolves relative links against the page, not the site root", () => {
    assert.deepEqual(links('<a href="join.html">x</a>', "https://p.edu/~prof/index.html"), [
      "https://p.edu/~prof/join.html",
    ]);
  });
  it("honours <base href>", () => {
    assert.deepEqual(links('<base href="/lab/"><a href="jobs">x</a>', "https://p.edu/a/b"), [
      "https://p.edu/lab/jobs",
    ]);
  });
  it("recognises a page by its link text", () => {
    assert.deepEqual(links('<a href="/p7.html"><b>Open positions</b></a>', "https://p.edu/"), [
      "https://p.edu/p7.html",
    ]);
  });
  it("skips other sites, mail links, files and the page itself", () => {
    const html =
      '<a href="https://o.com/jobs">Jobs</a><a href="mailto:jobs@p.edu">Jobs</a><a href="jobs.pdf">Jobs</a><a href="#jobs">Jobs</a>';
    assert.deepEqual(links(html, "https://p.edu/"), []);
  });
});

describe("openings", () => {
  const open: Array<[string, string[]]> = [
    ["Our lab, founded in 2019, is looking for a funded PhD student to join.", ["PhD"]],
    ["We are looking for a postdoctoral fellow. A PhD in physics is required.", ["PostDoc"]],
    ["PhD and postdoc positions available in our group!", ["PhD", "PostDoc"]],
    ["Applications are invited for a JRF position under a SERB project.", ["Research Assistant"]],
    ["Open PhD positions\nPlease email your CV to the address below.", ["PhD"]],
    ["You are welcome to apply now for a PhD position starting this autumn.", ["PhD"]],
    ["I am always looking for motivated PhD students with a theory background.", ["PhD"]],
    ["Wir suchen eine Doktorandin oder einen Doktoranden für Quantenoptik.", ["PhD"]],
    ["Nous recherchons un doctorant en physique des particules.", ["PhD"]],
    ["博士課程の学生を募集しています。", ["PhD"]],
    ["课题组招聘博士后，待遇优厚。", ["PostDoc"]],
    ["박사과정 학생을 모집합니다.", ["PhD"]],
  ];
  for (const [text, want] of open) it(`finds: ${text.slice(0, 50)}`, () => assert.deepEqual(levels(text), want));

  const none = [
    "There are currently no open positions for PhD students in the group.",
    "We are not currently hiring postdocs, please check back later.",
    "We don't have any openings for PhD students at the moment.",
    "The PhD position has been filled. Thanks to everyone who applied now.",
    "Open PhD positions for Fall 2022: apply now with your CV.",
    "We are looking for a PhD student, apply by 15 March 2026 please.",
    "Congratulations to Maria, who defended her PhD thesis topic on lasers!",
    "Open PhD positions\nThere are no openings at this time.",
    "Her doctoral work was on cold atoms in optical lattices.",
    "The PhD program requires 12 credits of graduate coursework.",
  ];
  for (const text of none) it(`ignores: ${text.slice(0, 50).replace("\n", " / ")}`, () => assert.deepEqual(levels(text), []));

  it("does not use physics keywords for other fields", () => {
    const text = "We are hiring a PhD student to design a hardware accelerator for ML.";
    assert.equal(find(text, "Computer Science")[0].subfield, "Fallback");
  });
  it("lists one opening per level", () => {
    const text = "We are hiring a PhD student in optics.\nWe are hiring a PhD student in lasers.";
    assert.equal(find(text).length, 1);
  });
});

describe("deadlines", () => {
  const cases: Array<[string, string | null]> = [
    ["Apply by March 5, 2027", "2027-03-05"],
    ["Deadline: 5th of April 2027", "2027-04-05"],
    ["Bewerbungsfrist: 31.03.2027", "2027-03-31"],
    ["締切 2027年4月1日", "2027-04-01"],
    ["2027年4月1日まで", "2027-04-01"],
    ["Date limite : 2027-05-06", "2027-05-06"],
    ["The position starts on 1 September 2027", null],
    ["Starts 1 September 2027. Deadline: 1 May 2027", "2027-05-01"],
    ["Deadline 03/04/2027", null],
    ["Deadline 2027-02-31", null],
  ];
  for (const [text, want] of cases) it(text, () => assert.equal(parseDeadlineFromText(text), want));
});

describe("page comparison", () => {
  it("ignores counters, dates and order", () => {
    const a = "Welcome to the quantum group\nVisitors: 1234\nLast updated 3 Jan 2026\nNews from the lab today";
    const b = "News from the lab today\nWelcome to the quantum group\nVisitors: 1299\nLast updated 4 Jan 2026";
    assert.equal(comparableText(a), comparableText(b));
  });
  it("reports what was added", () => {
    assert.deepEqual(findAddedLines("An old line of text", "An old line of text\nA new paper was accepted"), [
      "A new paper was accepted",
    ]);
  });
});

describe("stripHtml", () => {
  it("survives impossible character codes", () => {
    assert.equal(stripHtml("a&#99999999;b&#xFFFFFFFF;c&#xD800;d"), "a b c d");
  });
  it("decodes entities once", () => {
    assert.equal(stripHtml("&amp;lt;b&amp;gt; &lt;i&gt; R&amp;D"), "&lt;b&gt; <i> R&D");
  });
});

describe("lines seen on real pages", () => {
  it("does not take a CV for an opening", () => {
    for (const line of [
      "Phd in 1979 from Flinders University, Adelaide. Thesis topic: Electron Collisions with Alkali Atoms",
      "PhD (2011), postdoctoral fellowship at Example University",
      "During his PhD he held a funded PhD position in Vienna",
    ]) assert.deepEqual(levels(line), [], line);
  });
  it("still finds the genuine ones", () => {
    for (const [line, level] of [
      ["Seeking a few Research Scientists, Postdoctoral Researchers, or Research Associates (26-443) Open until filled", "PostDoc"],
      ["We have several PhD positions for motivated candidates interested in one the following areas:", "PhD"],
      ["Open postdoc position. Applicants must have completed a PhD.", "PostDoc"],
      ["PhD positions 2027 are open", "PhD"],
    ]) assert.deepEqual(levels(line), [level], line);
  });
});

it("does not take a professor who accepts students for a faculty job", () => {
  assert.deepEqual(
    levels("I am accepting students! Read about how to apply. Serina Chang is an Assistant Professor at UC Berkeley."),
    ["PhD"]
  );
});
