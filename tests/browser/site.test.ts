/**
 * Builds the public site from sample data and uses it in a real browser.
 * Needs Chrome; set CHROME_PATH if it is not in the usual place.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright-core";
import { LANGUAGES } from "../../site/i18n";
import { addScientist, setupTempDb } from "../helpers";

setupTempDb();
const OUT = path.join(path.dirname(process.env.DOOMX_DB_PATH!), "site");
const TYPES: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".xml": "text/xml", ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const axe = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

async function buildSample() {
  const { getDb, checkpointAndCloseDb } = await import("../../src/lib/db");
  const db = getDb();
  const people: Array<[string, string, string, string, string]> = [
    ["Ana Müller", "Germany", "DE", "Chemistry", "Electrochemistry, batteries"],
    ["Kenji Sato", "Japan", "JP", "Physics", "Topological superconductivity, magnetism"],
    ["Joana Silva", "Brazil", "BR", "Mathematics", "Number theory, modular forms"],
  ];
  for (let i = 0; i < 60; i++) {
    const [name, country, code, field, topics] = people[i % 3];
    addScientist(db, `p${i}`, {
      name: i < 3 ? name : `${name} ${i}`, title: "Professor", primary_field: field,
      subfields: JSON.stringify([`${field} topic`]), country, country_code: code,
      institution_name: `University ${i % 7}`, lab_url: `https://example.edu/${i}`,
      email: i === 1 ? "office@example.edu" : `p${i}@example.edu`, email_kind: i === 1 ? "shared" : "direct",
      research_summary: `Professor at University. Research: ${topics}.`, source: "global-dept-directory",
    });
  }
  const levels = ["PhD", "PostDoc", "Master", "Faculty"];
  for (let i = 0; i < 12; i++) {
    const [, country, code, field] = people[i % 3];
    db.prepare(
      `INSERT INTO vacancies (id, scientist_id, scientist_name, institution_name, title, degree_level, field,
         subfield, country, country_code, description, funding_info, deadline, apply_url, source_url, source,
         status, detected_at, updated_at, last_seen_at)
       VALUES (?, ?, ?, 'University', ?, ?, ?, 'Topic', ?, ?, 'Open position', ?, ?, ?, 'https://example.edu/job', ?, 'open', ?, ?, ?)`
    ).run(
      `v${i}`, `p${i}`, "Someone", i === 0 ? '<img src=x onerror="alert(1)"> position' : `Opening ${i}`,
      levels[i % 4], field, country, code, i % 2 ? "Funding" : null, i % 2 ? day(i + 1).slice(0, 10) : null,
      i === 1 ? "javascript:alert(1)" : "https://example.edu/apply", i % 2 ? "lab-crawler" : "inspire-hep",
      day(-i), day(-i), day(0)
    );
  }
  db.prepare(
    `INSERT INTO webpage_updates (id, scientist_id, url, update_type, summary, detected_at)
     VALUES ('u1', 'p0', 'https://example.edu/0', 'news_update', 'New text', ?)`
  ).run(day(-1));
  checkpointAndCloseDb();
  execFileSync(process.execPath, ["--import", "tsx", "scripts/build-pages.ts"], {
    env: { ...process.env, DOOMX_OUT_DIR: OUT, DOOMX_MIN_SCIENTISTS: "1" },
    stdio: ["ignore", "ignore", "pipe"],
  });
}

describe("the public site in a browser", () => {
  let browser: Browser;
  let server: http.Server;
  let url = "";
  const problems: string[] = [];

  async function open(hash = "", options: BrowserContextOptions = {}, storage: Record<string, unknown> = {}) {
    const context = await browser.newContext({
      locale: "en-US", viewport: { width: 1280, height: 900 }, acceptDownloads: true,
      reducedMotion: "reduce", ...options,
    });
    context.setDefaultTimeout(10_000);
    const page = await context.newPage();
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    page.on("pageerror", (e) => problems.push(String(e)));
    page.on("dialog", (d) => (problems.push(`dialog: ${d.message()}`), d.dismiss()));
    await page.addInitScript((items) => {
      for (const [k, v] of Object.entries(items)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v));
    }, storage);
    await page.goto(url + hash);
    await page.waitForSelector("#view > *");
    return page;
  }
  const count = async (page: Page) =>
    Number((await page.locator(".results-meta strong").innerText()).replace(/\D/g, ""));
  const download = async (page: Page, selector: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator(selector).first().click()]);
    return fs.readFileSync(await file.path(), "utf8");
  };

  before(async () => {
    await buildSample();
    server = http.createServer((req, res) => {
      const name = req.url!.split("?")[0].replace(/\/$/, "/index.html");
      fs.readFile(path.join(OUT, name), (err, body) => {
        if (err) return res.writeHead(404).end();
        res.writeHead(200, { "content-type": TYPES[path.extname(name) || ".html"] ?? "text/plain" }).end(body);
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }
    );
  });
  after(async () => {
    await browser?.close();
    server?.close();
  });

  it("searches without accents, filters, and keeps every view in the address", async () => {
    const page = await open();
    assert.equal(await count(page), 60);
    await page.fill("#f-q", "muller electrochemistry");
    await page.waitForURL("**q=muller**");
    assert.equal(await count(page), 20);
    await page.fill("#f-q", "");
    await page.waitForFunction(() => !location.hash.includes("q="));
    await page.selectOption("#f-country", "JP");
    assert.equal(await count(page), 20);
    const copy = await open(new URL(page.url()).hash);
    assert.equal(await count(copy), 20);
    await page.goBack();
    assert.equal(await count(page), 60);
  });

  it("ranks by interests", async () => {
    const page = await open();
    await page.fill("#interests", "superconductivity");
    await page.waitForSelector(".tag-match");
    assert.match(await page.locator(".card .scientist-name").first().innerText(), /Kenji/);
  });

  it("drafts an email, tracks progress and warns about shared addresses", async () => {
    const page = await open("#scientists?profile=p1");
    await page.waitForSelector("dialog[open] .alert-info");
    await page.fill("#sender-name", "Priya");
    assert.match(await page.inputValue("#draft-body"), /superconductivity[\s\S]*Priya$/);
    await page.selectOption("#progress", "Emailed");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !location.hash.includes("profile"));
    await page.click('.nav-link[href="#saved"]');
    assert.equal(await page.locator("#view .card").count(), 1);
  });

  it("shows openings safely and exports them", async () => {
    const page = await open("#vacancies");
    assert.equal(await count(page), 12);
    assert.match(await page.locator(".vacancy-title").first().innerText(), /<img/);
    assert.equal(await page.locator('a[href^="javascript"]').count(), 0);
    assert.match(await download(page, '[data-action="calendar"]'), /BEGIN:VEVENT/);
    assert.equal((await download(page, '[data-action="csv"]')).trim().split("\r\n").length, 13);
    await page.check("#f-funded");
    assert.equal(await count(page), 6);
    await page.click('[data-action="save-search"]');
    await page.click('.nav-link[href="#saved"]');
    assert.equal(await page.locator(".saved-search").count(), 1);
    const feeds = await page.locator('#view a[href*="feeds/"]').evaluateAll((a) => a.map((x) => (x as HTMLAnchorElement).href));
    for (const feed of feeds) assert.equal((await fetch(feed)).status, 200, feed);
  });

  it("marks openings found since the last visit and overdue follow-ups", async () => {
    const page = await open("#vacancies", {}, { doomx_last_visit: day(-3.5) });
    assert.equal(await page.locator(".tag-new").count(), 4);
    const saved = await open("#saved", {}, {
      doomx_outreach: { p0: { status: "Emailed", at: day(-12) }, p2: "Emailed" }, // older plain format too
      doomx_bookmarks: ["vacancy:gone"],
    });
    assert.equal(await saved.locator("#view p.alert-info").count(), 1);
    assert.equal(await saved.locator("#view .alert-error").count(), 1);
  });

  it("fits a small phone in every language", async () => {
    for (const [lang] of LANGUAGES) {
      const page = await open("", { viewport: { width: 360, height: 740 }, locale: lang });
      assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
      for (const tab of ["scientists", "vacancies", "countries", "updates", "saved"]) {
        await page.click(`.nav-link[href="#${tab}"]`);
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(extra <= 0, `${lang} #${tab} is ${extra}px too wide`);
      }
      await page.context().close();
    }
  });

  it("has a page per language that also works without JavaScript", async () => {
    const page = await open("es/");
    assert.match(await page.locator("h1").innerText(), /profesores/);
    assert.equal(await count(page), 60);
    await page.click('.nav-link[href="#saved"]');
    const feed = await page.locator('#view a[href*="feeds/"]').first().evaluate((a) => (a as HTMLAnchorElement).href);
    assert.equal(feed, `${url}feeds/all.xml`);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const plain = await context.newPage();
    await plain.goto(`${url}ar/`);
    assert.equal(await plain.locator("html").getAttribute("dir"), "rtl");
    assert.equal(await plain.locator(".plain-list li").count(), 12);
    assert.equal(await plain.locator('a[href^="javascript"], .plain-list img').count(), 0);
    assert.equal(await plain.locator("link[hreflang]").count(), LANGUAGES.length + 1);
  });

  it("passes the accessibility audit in light and dark", async () => {
    for (const [theme, lang] of [["light", "en"], ["dark", "ar"]]) {
      for (const hash of ["#scientists", "#vacancies", "#countries", "#updates", "#saved", "#scientists?profile=p1"]) {
        const page = await open(hash, { bypassCSP: true }, {
          doomx_theme: theme, doomx_lang: lang, doomx_bookmarks: ["vacancy:gone", "vacancy:v3", "scientist:p1"],
          doomx_searches: [{ tab: "vacancies", query: "", seenAt: day(-2) }],
        });
        await page.evaluate(axe);
        const found = await page.evaluate(async () => {
          const { violations } = await (window as unknown as {
            axe: { run(): Promise<{ violations: Array<{ id: string; nodes: Array<{ target: unknown }> }> }> };
          }).axe.run();
          return violations.map((v) => `${v.id}: ${v.nodes[0].target}`);
        });
        assert.deepEqual(found, [], `${hash} ${theme} ${lang}`);
        await page.context().close();
      }
    }
  });

  it("caused no errors, script injection or blocked content", () => assert.deepEqual(problems, []));
});
