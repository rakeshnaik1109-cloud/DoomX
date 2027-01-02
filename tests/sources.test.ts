import assert from "node:assert/strict";
import test from "node:test";
import { addScientist, setupTempDb } from "./helpers";
import { getDb } from "../src/lib/db";
import {
  currentPost,
  isSeniorRole,
  personDetails,
  syncOrcidResearchers,
} from "../src/lib/ingest/orcid-researchers";
import { classifyResearcher } from "../src/lib/ingest/classify";
import { fieldOfJob } from "../src/lib/ingest/physics";
import { tidyAfterSync } from "../src/lib/maintenance";
import { fetchJson } from "../src/lib/net/json-api";

setupTempDb();

const job = (role: string | null, start = "2015", end: string | null = null, country = "BR") => ({
  summaries: [
    {
      "employment-summary": {
        "role-title": role,
        "department-name": "Química",
        "start-date": { year: { value: start } },
        "end-date": end ? { year: { value: end } } : null,
        organization: {
          name: "Universidade de São Paulo",
          address: { city: "São Paulo", country },
          "disambiguated-organization": {
            "disambiguated-organization-identifier": "https://ror.org/036rp1748",
            "disambiguation-source": "ROR",
          },
        },
      },
    },
  ],
});

test("faculty titles are recognised in several languages", () => {
  for (const role of [
    "Professor", "Associate Professor", "Professeur des universités", "Profesor Titular",
    "Professora Adjunta", "Senior Lecturer", "Maître de conférences", "Catedrático",
    "Group Leader", "Principal Investigator", "教授", "Universitätsprofessor", "Professore ordinario",
    "Assistant Professor (Tenure Track)", "Head of the Imaging Lab", "Prof. Dr.",
  ]) assert.ok(isSeniorRole(role), role);
  for (const role of [
    "PhD Student", "Postdoctoral Researcher", "Post-doc, group leader track", "Research Assistant",
    "Professor Emeritus", "Visiting Professor", "Teaching Assistant", "Software Engineer", "Assistant Lecturer", "Professional Officer",
    "PhD candidate with Professor Silva", "Adjunct Professor", "",
  ]) assert.ok(!isSeniorRole(role), role);
});

test("only a present senior post counts, the newest first", () => {
  assert.equal(currentPost({ "affiliation-group": [job("Professor", "2001", "2010")] }), null);
  assert.equal(currentPost({ "affiliation-group": [job("PhD Student")] }), null);
  assert.equal(currentPost({}), null);
  const post = currentPost({
    "affiliation-group": [job("Lecturer", "2005"), job("Professor", "2018"), job(null, "2022")],
  });
  assert.equal(post?.role, "Professor");
  assert.equal(post?.countryCode, "BR");
  assert.equal(post?.ror, "https://ror.org/036rp1748");
});

test("social networks and unsafe addresses are not lab pages", () => {
  const d = personDetails({
    "researcher-urls": {
      "researcher-url": [
        "https://www.linkedin.com/in/x", "https://scholar.google.com/citations?user=1",
        "https://scholar.google.com.br/citations?user=1", "https://x.com/someone",
        "https://github.com/someone", "http://lattes.cnpq.br/123", "http://127.0.0.1/a",
        "javascript:alert(1)", "http://a.edu/xhttp://a.edu/x", "https://someone.github.io", "https://www.iq.usp.br/labs/silva",
        "https://www.physics.ox.ac.uk/people/x",
      ].map((value) => ({ url: { value } })),
    },
    keywords: { keyword: [{ content: "catalysis, zeolites" }, { content: "green chemistry" }] },
  });
  assert.deepEqual(d.websites, [
    "https://someone.github.io", "https://www.iq.usp.br/labs/silva", "https://www.physics.ox.ac.uk/people/x",
  ]);
  assert.deepEqual(d.keywords, ["catalysis", "zeolites", "green chemistry"]);
});

test("the ORCID import keeps reachable group leaders and rechecks them later", async () => {
  const ids = ["0000-0001-0000-0001", "0000-0001-0000-0002", "0000-0001-0000-0003", "0000-0001-0000-0004"];
  let retired = false;
  const lookup = async <T>(url: string): Promise<T | null> => {
    const reply = (): unknown => {
      if (url.includes("expanded-search")) {
        return {
          "expanded-result": ids.map((id, i) => ({
            "orcid-id": id, "given-names": "Ana", "family-names": `Silva${i}`, "institution-name": ["USP"],
          })),
        };
      }
      const i = ids.findIndex((id) => url.includes(id));
      if (i === 3) return null; // service trouble
      if (url.endsWith("/employments")) {
        return { "affiliation-group": [job(i === 1 ? "PhD Student" : "Professor", "2015", retired ? "2026" : null)] };
      }
      return i === 0
        ? { "researcher-urls": { "researcher-url": [{ url: { value: "https://iq.usp.br/silva" } }] } }
        : {};
    };
    return reply() as T | null;
  };
  const now = new Date();
  const first = await syncOrcidResearchers({ lookup, topics: 2, universities: ["USP"], now });
  assert.deepEqual(
    { ...first, examined: 0 },
    { examined: 0, added: 1, rechecked: 0, removed: 0, universitiesDone: 1 }
  );
  // Settled profiles are not looked up again; the unanswered one is.
  const again = await syncOrcidResearchers({ lookup, topics: 1, universities: [], now });
  assert.equal(again.examined, 1);
  const row = getDb()
    .prepare(`SELECT * FROM scientists WHERE source = 'orcid-registry'`)
    .get<Record<string, string>>()!;
  assert.equal(row.title, "Professor");
  assert.equal(row.country, "Brazil");
  assert.equal(row.lab_url, "https://iq.usp.br/silva");

  retired = true;
  const later = await syncOrcidResearchers({
    lookup, maxPeople: 0, now: new Date(now.getTime() + 61 * 86_400_000),
  });
  assert.deepEqual(later, { examined: 0, added: 0, rechecked: 1, removed: 1, universitiesDone: 0 });
});

test("requests are repeated when a service is busy, not when it refuses", async () => {
  const replies = (statuses: number[]) => {
    let calls = 0;
    const fake = (async () => {
      const status = statuses[Math.min(calls++, statuses.length - 1)];
      return new Response('{"ok":1}', { status, headers: { "retry-after": "0.01" } });
    }) as typeof fetch;
    return { fake, count: () => calls };
  };
  const busy = replies([429, 503, 200]);
  assert.deepEqual(await fetchJson("https://api.example.org/a", 1000, busy.fake), { ok: 1 });
  assert.equal(busy.count(), 3);
  const refused = replies([404]);
  assert.equal(await fetchJson("https://api.example.org/a", 1000, refused.fake), null);
  assert.equal(refused.count(), 1);
});

test("old guesses are removed, and adverts are no longer lab pages", () => {
  const db = getDb();
  addScientist(db, "orcid:x", { name: "Old Guess", source: "orcid+ror" });
  addScientist(db, "contact:y", { name: "Con Tact", source: "inspire-hep", lab_url: "https://jobs.example.edu/7" });
  addScientist(db, "ind:z", { name: "Lab Person", lab_url: "https://physics.example.edu/z" });
  tidyAfterSync();
  const rows = db
    .prepare(`SELECT id, lab_url FROM scientists WHERE id IN ('orcid:x','contact:y','ind:z') ORDER BY id`)
    .all<{ id: string; lab_url: string | null }>()
    .map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { id: "contact:y", lab_url: null },
    { id: "ind:z", lab_url: "https://physics.example.edu/z" },
  ]);
});

test("jobs outside physics get their own field", () => {
  assert.equal(fieldOfJob(["cs", "stat.ML"])?.field, "Computer Science");
  assert.equal(fieldOfJob(["math"])?.field, "Mathematics");
  assert.equal(fieldOfJob(["cs", "hep-ex"]), null);
  assert.equal(fieldOfJob(["math-ph"]), null);
  assert.equal(fieldOfJob([]), null);
});

test("researchers are filed by department first, then by keywords", () => {
  const field = (dept: string | null, ...words: string[]) => classifyResearcher(dept, words)?.field ?? null;
  assert.equal(field("Department of Physics", "machine learning"), "Physics");
  assert.equal(field("Graduate School of Information Science", "optics"), "Computer Science");
  assert.equal(field("大学院理学研究科 化学専攻"), "Chemistry");
  assert.equal(field(null, "algebraic geometry", "number theory"), "Mathematics");
  assert.equal(field("Graduate School of Science", "seismology", "earthquakes"), "Earth & Climate Science");
  assert.equal(field("Faculty of Law", "artificial intelligence", "privacy"), null);
  assert.equal(field("Department of Surgery", "stem cells", "proteins"), null);
  assert.equal(field(null, "robotics"), null);
  assert.equal(
    classifyResearcher("Department of Chemistry", ["lithium batteries", "electrochemistry"])?.subfield,
    "Electrochemistry & Clean Energy"
  );
});
