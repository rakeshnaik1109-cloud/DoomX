import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { addScientist, setupTempDb } from "./helpers";

setupTempDb();

describe("crawler across runs", () => {
  let server: http.Server;
  let base = "";
  const pages = new Map<string, string | number>();
  const requested: string[] = [];
  type Modules = typeof import("../src/lib/crawler/monitor") & typeof import("../src/lib/db");
  let m: Modules;

  before(async () => {
    m = { ...(await import("../src/lib/crawler/monitor")), ...(await import("../src/lib/db")) };
    server = http.createServer((req, res) => {
      requested.push(req.url!);
      const page = pages.get(req.url!);
      if (typeof page === "string") res.writeHead(200, { "content-type": "text/html" }).end(page);
      else res.writeHead(page ?? 404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    addScientist(m.getDb(), "a", { lab_url: `${base}/~a/` });
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });

  const crawl = (options = {}) =>
    m.crawlScientistWebpages({ fetchOptions: { allowPrivateForTests: true }, hostDelayMs: 0, ...options });
  const vacancy = () =>
    m.getDb().prepare(`SELECT * FROM vacancies WHERE scientist_id = 'a'`).get<Record<string, string | null>>();
  const updates = () =>
    m.getDb().prepare(`SELECT update_type AS t, summary FROM webpage_updates ORDER BY rowid`).all<{ t: string; summary: string }>();

  it("treats a first visit as a baseline, not a change", async () => {
    pages.set("/~a/", '<p>The laser group studies light</p><a href="join.html">Join us</a>');
    pages.set("/~a/join.html", "<p>Information about our laboratory</p>");
    const run = await crawl();
    assert.deepEqual([run.checked, run.baselined, run.changed], [1, 1, 0]);
    assert.equal(updates().length, 0);
  });

  it("sees no change when nothing changed", async () => {
    const run = await crawl();
    assert.deepEqual([run.unchanged, run.changed], [1, 0]);
  });

  it("finds an opening added to the linked page", async () => {
    pages.set("/~a/join.html", "<p>We are hiring a PhD student in optics</p>");
    const run = await crawl();
    assert.deepEqual([run.changed, run.vacanciesExtracted], [1, 1]);
    assert.equal(vacancy()?.status, "open");
    assert.equal(vacancy()?.source_url, `${base}/~a/join.html`);
    assert.deepEqual(updates().map((u) => u.t), ["vacancy_detected"]);
  });

  it("does not list it twice", async () => {
    const run = await crawl();
    assert.deepEqual([run.unchanged, run.vacanciesExtracted], [1, 0]);
    assert.equal(updates().length, 1);
  });

  it("keeps it open while the linked page has a server error", async () => {
    pages.set("/~a/join.html", 503);
    await crawl();
    assert.equal(vacancy()?.status, "open");
  });

  it("closes it once it is gone, and says what changed", async () => {
    pages.set("/~a/join.html", "<p>All positions are taken, thank you</p>");
    const run = await crawl();
    assert.equal(run.vacanciesClosed, 1);
    assert.equal(vacancy()?.status, "closed");
    assert.ok(updates().some((u) => u.t === "vacancy_closed"));
    assert.ok(updates().some((u) => u.summary.includes("All positions are taken")));
  });

  it("reopens the same listing when it returns", async () => {
    pages.set("/~a/join.html", "<p>We are hiring a PhD student in optics</p>");
    await crawl();
    assert.equal(vacancy()?.status, "open");
    assert.equal(vacancy()?.closed_at, null);
  });

  it("closes openings when the page is removed", async () => {
    pages.delete("/~a/");
    const run = await crawl();
    assert.deepEqual([run.unreachable, run.vacanciesClosed], [1, 1]);
  });

  it("obeys robots.txt", async () => {
    pages.set("/robots.txt", "User-agent: *\nDisallow: /~a/");
    requested.length = 0;
    const run = await crawl();
    assert.equal(run.skippedRobots, 1);
    assert.deepEqual(requested, ["/robots.txt"]);
    pages.delete("/robots.txt");
  });

  it("reaches every lab in turn and skips shared department pages", async () => {
    const db = m.getDb();
    db.exec("DELETE FROM scientists");
    for (let i = 0; i < 7; i++) {
      pages.set(`/~p${i}/`, `<p>Research page number ${i}</p>`);
      addScientist(db, `p${i}`, { name: `Person ${i}`, lab_url: `${base}/~p${i}/` });
    }
    addScientist(db, "s1", { name: "One", lab_url: `${base}/dept` });
    addScientist(db, "s2", { name: "Two", lab_url: `${base}/dept` });
    const seen = new Set<string>();
    for (let run = 0; run < 3; run++) {
      for (const o of (await crawl({ limit: 3 })).outcomes) seen.add(o.scientistId);
      await new Promise((r) => setTimeout(r, 5));
    }
    assert.equal(seen.size, 7);
    assert.ok(!seen.has("s1"));
  });

  it("does not credit one person with another person's page", async () => {
    const db = m.getDb();
    db.exec("DELETE FROM scientists");
    addScientist(db, "b", { lab_url: `${base}/~b/` });
    pages.set("/~b/", '<p>My research page about light</p><a href="/~c/jobs.html">Jobs</a>');
    pages.set("/~c/jobs.html", "<p>We are hiring a PhD student in optics</p>");
    assert.equal((await crawl()).vacanciesExtracted, 0);
  });
});
