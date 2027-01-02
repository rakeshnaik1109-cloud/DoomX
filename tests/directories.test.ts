import assert from "node:assert/strict";
import { test } from "node:test";
import { getDb } from "../src/lib/db";
import { DIRECTORIES, facultyTitle, fetchDirectory, personName, readDirectory } from "../src/lib/ingest/directories";
import { directoryKey } from "../src/lib/ingest/global-universities";
import { canonicalInstitution } from "../src/lib/ingest/universities";
import { setupTempDb } from "./helpers";
import { mergeDuplicateScientists, nameKey, unifyInstitutions } from "../src/lib/maintenance";

setupTempDb();

const directory = (part: string) => DIRECTORIES.find((d) => d.url.includes(part))!;

test("names are put in given-family order", () => {
  assert.equal(personName("TORIKAI, Kohei"), "Kohei Torikai");
  assert.equal(personName("KUBO Hideo", true), "Hideo Kubo");
  assert.equal(personName("INOUE TARO Kaiki", true), "Kaiki Inoue Taro");
  assert.equal(personName("*KAWABE<br />Tohru", true), "Tohru Kawabe");
  assert.equal(personName("LI Qianxiao ", true), "Qianxiao Li");
  assert.equal(personName("Hiroyuki MINO"), "Hiroyuki Mino");
  assert.equal(personName("Professor Dame Clare Grey FRS"), "Clare Grey");
  assert.equal(personName("Lin Lin (林霖)"), "Lin Lin");
  assert.equal(personName("Prof. Zhendong Zhang"), "Zhendong Zhang");
  assert.equal(personName("Le&nbsp;Gall, Fran&#231;ois"), "François Le Gall");
  assert.equal(personName("Room 2-355"), null);
  assert.equal(personName("Faculty"), null);
});

test("only people who can take on students are listed", () => {
  assert.equal(facultyTitle("Milton Harris ’29 Ph.D. Professor of Chemistry", "US"), "Professor");
  assert.equal(facultyTitle("Assoc. Prof. ", "JP"), "Associate Professor");
  assert.equal(facultyTitle("Prof of Physics & e-Science, Director", "GB"), "Professor");
  assert.equal(facultyTitle("Senior Lecturer", "GB"), "Senior Lecturer");
  assert.equal(facultyTitle("Lecturer", "US"), null);
  for (const no of ["Professor Emeritus", "Visiting Professor", "Associate Teaching Professor",
    "Professor,<br> Teaching Stream", "Instructional Professor", "Graduate Student", "Adjunct Professor"]) {
    assert.equal(facultyTitle(no, "US"), null, no);
  }
});

test("a directory card gives name, post, topics, address and own page", () => {
  const html = `<div class="people"><h5>LI Qianxiao </h5><p class="designation"><b>Associate Professor <br><em>Fellow</em></b></p>
    <a href="mailto:matlq@nus.edu.sg"> matlq@nus.edu.sg</a><p><b>Research:</b> <span>Machine learning; stochastic optimization</span></p>
    <a href="https://discovery.nus.edu.sg/1-li">NUS Discovery</a></div>
    <div class="people"><h5>TAN Old</h5><p class="designation">Emeritus Professor</p></div>
    <div class="people"><h5>WEE Ann</h5><p class="designation">Professor</p></div>
    <footer>${"x ".repeat(900)}<a href="mailto:press@nus.edu.sg">Press</a></footer>`;
  const people = readDirectory(directory("math.nus.edu.sg"), html);
  assert.deepEqual(people.map((p) => p.name), ["Qianxiao Li", "Ann Wee"]);
  assert.deepEqual(people[0], {
    name: "Qianxiao Li", title: "Associate Professor", email: "matlq@nus.edu.sg",
    facultyUrl: "https://discovery.nus.edu.sg/1-li", labUrl: "https://discovery.nus.edu.sg/1-li",
    researchTopics: "Machine learning; stochastic optimization", field: "Mathematics",
    subfield: "Probability & Statistics",
  });
  // The footer belongs to nobody, and unknown topics stay unknown.
  assert.equal(people[1].email, null);
  assert.equal(people[1].labUrl, null);
  assert.equal(people[1].subfield, null);
});

test("a page covering several sciences files people by their topic", () => {
  const row = (name: string, topic: string) =>
    `<tr> <td> ${name} </td> <td> [Associate Professor] </td> <td> <a href="http://lab.example.jp/x/" target=_blank>${topic}</a> </td> </tr>`;
  const people = readDirectory(
    directory("sci.kyushu-u.ac.jp"),
    `<table>${row("TORIKAI, Kohei", "Bioanalytical Chemistry")}${row("ARIGA, Tomoko", "Experimental Subatomic Physics")}${row("ITO, Ken", "University History")}</table>`
  );
  assert.deepEqual(people.map((p) => [p.name, p.field]), [["Kohei Torikai", "Chemistry"], ["Tomoko Ariga", "Physics"]]);
  assert.equal(people[0].labUrl, "http://lab.example.jp/x/");
});

test("numbered pages are read until there are no new people", async () => {
  const spec = { ...directory("physics.ox.ac.uk"), pages: 9 };
  const card = (name: string) =>
    `<article class="profile"><a href="/our-people/${name}"><div class="field hrf-name x">Ann ${name}</div><div class="job-title-output x">Professor of Physics</div></a></article>`;
  const asked: string[] = [];
  const people = await fetchDirectory(spec, async (url) => {
    asked.push(url);
    const page = Number(new URL(url).searchParams.get("page") ?? 0);
    return card(["Adams", "Baker", "Baker"][page] ?? "Baker");
  });
  assert.deepEqual(people.map((p) => p.name), ["Ann Adams", "Ann Baker"]);
  assert.equal(asked.length, 3);
  assert.equal(people[0].facultyUrl, "https://www.physics.ox.ac.uk/our-people/Adams");
});

test("every directory has its own place in the snapshot", () => {
  assert.equal(new Set(DIRECTORIES.map(directoryKey)).size, DIRECTORIES.length);
  for (const d of DIRECTORIES) assert.equal(canonicalInstitution(d.at.name), d.at.name);
});

test("a university has one name, and a person found twice is one person", () => {
  assert.equal(canonicalInstitution("The University of Tokyo"), "University of Tokyo");
  assert.equal(canonicalInstitution("京都大学 / Kyoto University"), "Kyoto University");
  assert.equal(canonicalInstitution("京都大学"), "京都大学");
  assert.equal(canonicalInstitution("The Institute of Statistical Mathematics"), "Institute of Statistical Mathematics");
  assert.equal(canonicalInstitution("Tokyo Institute of Technology"), "Institute of Science Tokyo");
  assert.equal(nameKey("Matthew F. Bush"), nameKey("Matthew Bush"));
  assert.equal(nameKey("M. Bush"), null);

  const db = getDb();
  const add = db.prepare(
    `INSERT INTO scientists (id, name, primary_field, subfields, institution_id, institution_name, country, country_code, orcid, source, created_at, updated_at)
     VALUES (?, ?, 'Physics', '[]', NULL, ?, 'Japan', 'JP', ?, ?, ?, '2027-01-01')`
  );
  add.run("t1", "Ken A. Sato", "The University of Tokyo", "0000-0001-0000-0001", "orcid-registry", "2026-01-01");
  add.run("t2", "Ken Sato", "University of Tokyo", null, "global-dept-directory", "2026-01-02");
  add.run("t3", "Ken Sato", "Kyoto University", null, "global-dept-directory", "2026-01-03");
  unifyInstitutions();
  mergeDuplicateScientists();
  const left = db.prepare(`SELECT id, institution_name FROM scientists WHERE id LIKE 't_' ORDER BY id`).all<{ id: string; institution_name: string }>();
  assert.deepEqual(left.map((r) => [r.id, r.institution_name]), [["t1", "University of Tokyo"], ["t3", "Kyoto University"]]);
});
