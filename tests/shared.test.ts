import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDeadlineCalendar } from "../src/lib/shared/calendar";
import { toCsv } from "../src/lib/shared/csv";
import { daysUntil, isExpired } from "../src/lib/shared/dates";
import { buildVacancyFeed } from "../src/lib/shared/feed";
import { createMatcher } from "../src/lib/shared/matching";
import { buildOutreachDraft, mailtoLink, mainTopic } from "../src/lib/shared/outreach";

describe("matching", () => {
  const match = createMatcher([
    { id: "laser", parts: [["Optics, Photonics & Lasers", 1], ["ultrafast laser spectroscopy", 0.8]] },
    { id: "ml", parts: [["Artificial Intelligence & Machine Learning", 1]] },
    { id: "astro", parts: [["Astrophysics & Cosmology", 1]] },
  ]);
  const best = (q: string) => [...match(q)].sort((a, b) => b[1].score - a[1].score)[0]?.[0];
  it("ranks by topic", () => {
    assert.equal(best("I work on lasers and ultrafast optics"), "laser");
    assert.equal(best("cosmological simulations"), "astro");
  });
  it("understands abbreviations", () => assert.equal(best("ML"), "ml"));
  it("finds nothing for filler words", () => assert.equal(match("I want to work in the research group").size, 0));
  it("scores a partial match below a full one", () => {
    assert.ok(match("laser zymurgy").get("laser")!.score < match("laser").get("laser")!.score);
  });
});

describe("dates", () => {
  const now = new Date("2027-01-02T06:00:00Z"); // still 1 January on Baker Island
  it("counts days anywhere on Earth", () => {
    assert.equal(daysUntil("2027-01-01", now), 0);
    assert.equal(isExpired("2027-01-01", now), false);
    assert.equal(isExpired("2026-12-31", now), true);
    assert.equal(daysUntil("soon", now), null);
  });
});

describe("calendar", () => {
  it("writes valid folded events and skips items without a deadline", () => {
    const title = "博士課程, optics; " + "x".repeat(100);
    const ics = buildDeadlineCalendar([
      { id: "lab:1", title, institution: "KAIST", deadline: "2027-02-28", url: "https://x.edu/a" },
      { id: "2", title: "No date", institution: null, deadline: null, url: null },
    ]);
    assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 1);
    assert.match(ics, /DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301/);
    assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
    assert.ok(ics.replace(/\r\n /g, "").includes("博士課程\\, optics\\; "));
  });
});

describe("feed", () => {
  it("escapes what other sites wrote", () => {
    const xml = buildVacancyFeed({
      title: "A & B", siteUrl: "https://d.example/", selfUrl: "https://d.example/f.xml",
      vacancies: [{
        id: "v", title: "<script>\u0007 & co", degree_level: "PhD", field: "Physics", subfield: "Optics",
        institution_name: null, country: "India", description: "d", deadline: null, apply_url: null,
        source_url: null, detected_at: "2027-01-01T00:00:00Z",
      }],
    });
    assert.ok(xml.includes("[PhD] &lt;script&gt; &amp; co – India"));
    assert.ok(!xml.includes("localhost"));
  });
});

describe("csv", () => {
  it("defuses formulas and quotes", () => {
    assert.equal(toCsv([["=1+1", 'a "b"', -3, null]]), '\uFEFF"\'=1+1","a ""b""","-3",""\r\n');
  });
});

describe("outreach", () => {
  it("uses the first research topic, or the subfield", () => {
    assert.equal(mainTopic("Professor at X (Pune). Research: Cold atoms; Optics", "Physics"), "Cold atoms");
    assert.equal(mainTopic("Professor in Optics at X.", "Optics"), "Optics");
  });
  it("writes a draft and a safe mail link", () => {
    const d = buildOutreachDraft({
      intent: "PhD", professorName: "Ada Lee", institution: "KAIST", field: "Physics", subfield: "Optics",
      researchSummary: null, senderName: "Priya",
    });
    assert.match(d.body, /Dear Prof\. Ada Lee,[\s\S]*at KAIST[\s\S]*Priya$/);
    assert.ok(mailtoLink("a@x.edu?cc=b@y", "s", "b").startsWith("mailto:a@x.edu%3Fcc%3Db%40y?"));
  });
});
