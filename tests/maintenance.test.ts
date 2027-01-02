import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import { addScientist, setupTempDb } from "./helpers";

setupTempDb();

describe("upkeep", () => {
  let db: ReturnType<typeof import("../src/lib/db").getDb>;
  let mt: typeof import("../src/lib/maintenance");
  let mod: typeof import("../src/lib/moderation");
  let q: typeof import("../src/lib/queries");

  before(async () => {
    db = (await import("../src/lib/db")).getDb();
    mt = await import("../src/lib/maintenance");
    mod = await import("../src/lib/moderation");
    q = await import("../src/lib/queries");
  });
  beforeEach(() => db.exec("DELETE FROM vacancies; DELETE FROM scientists; DELETE FROM moderation_queue;"));

  const addVacancy = (id: string, fields: Record<string, string | null> = {}) => {
    const now = new Date().toISOString();
    const row = {
      id, title: "PhD position", degree_level: "PhD", subfield: "Optics", country: "India", country_code: "IN",
      description: "x", source: "inspire-hep", detected_at: now, updated_at: now, last_seen_at: now, ...fields,
    };
    db.prepare(`INSERT INTO vacancies (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => "?")})`).run(
      ...Object.values(row)
    );
  };
  const status = (id: string) =>
    db.prepare(`SELECT status FROM vacancies WHERE id = ?`).get<{ status: string }>(id)?.status;
  const ids = () => db.prepare(`SELECT id FROM scientists ORDER BY id`).all<{ id: string }>().map((r) => r.id);

  it("closes openings only after the deadline day is over everywhere", () => {
    addVacancy("v", { deadline: "2027-03-01" });
    mt.closeStaleVacancies(new Date("2027-03-02T11:00:00Z"));
    assert.equal(status("v"), "open");
    mt.closeStaleVacancies(new Date("2027-03-02T13:00:00Z"));
    assert.equal(status("v"), "closed");
  });

  it("closes crawled openings nobody has confirmed for 45 days", () => {
    addVacancy("old", { source: "lab-crawler", last_seen_at: "2020-01-01T00:00:00Z" });
    addVacancy("new", { source: "lab-crawler" });
    mt.closeStaleVacancies();
    assert.deepEqual([status("old"), status("new")], ["closed", "open"]);
  });

  it("closes INSPIRE jobs only on a clear answer", async () => {
    const old = { last_seen_at: "2020-01-01T00:00:00Z" };
    for (const n of ["1", "2", "3"]) addVacancy(n, { ...old, source_url: `https://inspirehep.net/jobs/${n}` });
    const answers = { "1": "open", "2": "closed", "3": "unknown" } as const;
    await mt.reconcileInspireVacancies({ lookup: async (id) => answers[id as "1"] });
    assert.deepEqual([status("1"), status("2"), status("3")], ["open", "closed", "open"]);
  });

  it("merges one person's records but not namesakes", () => {
    addScientist(db, "a1", { name: "Dr. Amit Kumar", email: "amit@x.in", created_at: "2026-01-01" });
    addScientist(db, "a2", { name: "Amit Kumar", email: "AMIT@x.in", subfields: '["Chemistry"]', created_at: "2026-02-01" });
    addScientist(db, "a3", { name: "Amit Kumar", email: "kumar2@x.in" });
    addScientist(db, "a4", { name: "Amit Kumar" });
    addVacancy("v", { scientist_id: "a2" });
    assert.equal(mt.mergeDuplicateScientists(), 1);
    assert.deepEqual(ids(), ["a1", "a3", "a4"]);
    assert.equal(db.prepare(`SELECT scientist_id AS s FROM vacancies`).get<{ s: string }>()?.s, "a1");
    assert.deepEqual(q.getScientistById("a1")?.scientist.subfields, ["Optics, Photonics & Lasers", "Chemistry"]);
  });

  it("recognises office and shared addresses", () => {
    addScientist(db, "1", { name: "Ann Lee", email: "litpadmin@s.edu" });
    addScientist(db, "2", { name: "Bob Ray", email: "dejones@s.edu" });
    addScientist(db, "3", { name: "Cy Fox", email: "dejones@s.edu" });
    addScientist(db, "4", { name: "Dee Jones", email: "dejones@s.edu" });
    addScientist(db, "5", { name: "Eve Headley", email: "headley@s.edu" });
    addScientist(db, "6", { name: "Info Sys", email: "physics.office@s.edu" });
    mt.classifyEmails();
    const kinds = db.prepare(`SELECT email_kind AS k FROM scientists ORDER BY id`).all<{ k: string }>().map((r) => r.k);
    assert.deepEqual(kinds, ["shared", "shared", "shared", "direct", "direct", "shared"]);
  });

  it("removes people who left, but keeps reviewed profiles", () => {
    const old = { updated_at: "2020-01-01T00:00:00Z" };
    addScientist(db, "gone", old);
    addScientist(db, "kept", old);
    addScientist(db, "here");
    const item = mod.queueForReview("claim", { title: "Dean" }, "kept") as { id: string };
    mod.reviewModerationItem(item.id, "approve");
    mt.pruneDepartedScientists();
    assert.deepEqual(ids(), ["here", "kept"]);
  });

  it("changes a profile only after approval, and keeps the change", () => {
    addScientist(db, "s", { title: "Professor" });
    const title = () => q.getScientistById("s")?.scientist.title;
    const { id } = mod.queueForReview("claim", { title: "Head of Lab" }, "s") as { id: string };
    assert.equal(title(), "Professor");
    assert.equal(mod.reviewModerationItem(id, "approve").ok, true);
    assert.equal(mod.reviewModerationItem(id, "approve").ok, false);
    assert.equal(title(), "Head of Lab");
    db.exec(`UPDATE scientists SET title = 'Professor'`);
    mt.tidyAfterSync();
    assert.equal(title(), "Head of Lab");
  });

  it("searches literally, without wildcards", () => {
    addScientist(db, "s");
    assert.equal(q.searchScientists({ q: "%" }).total, 0);
    assert.equal(q.searchScientists({ q: "ada" }).total, 1);
    assert.equal(q.searchScientists({ subfield: "Optics, Photonics & Lasers" }).total, 1);
    assert.equal(q.searchScientists({ subfield: "Optics" }).total, 0);
  });
});
