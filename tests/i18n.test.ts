import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { LANGUAGES, MESSAGES, pickLanguage, translate } from "../site/i18n";
import { ACADEMIC_FIELDS, COUNTRY_CENTROIDS } from "../src/lib/physics-taxonomy";
import { INQUIRY_TYPES } from "../src/lib/shared/outreach";

const source = fs.readFileSync(new URL("../site/app.ts", import.meta.url), "utf8");

test("every text the site asks for exists", () => {
  const literal = [...source.matchAll(/\bt\("([^"]+)"/g)].map((m) => m[1]);
  assert.ok(literal.length > 50);
  const keys = [
    ...literal,
    ...["scientists", "vacancies", "countries", "updates", "saved"].map((k) => `tab_${k}`),
    ...["match", "openings", "name", "recent", "deadline"].map((k) => `sort_${k}`),
    ...["None", "Saved", "Drafted", "Emailed", "Replied", "Interview"].map((k) => `st_${k}`),
    ...["news_update", "vacancy_detected", "vacancy_closed"].map((k) => `up_${k}`),
    ...["field", "subfield", "level", "region", "country", "institute"],
    ...["only_hiring", "only_email", "only_funded"],
    ...["PhD", "PostDoc", "Master", "Research Assistant", "Faculty"],
    ...INQUIRY_TYPES.filter((k) => k !== "JRF" && k !== "Internship"),
    ...ACADEMIC_FIELDS.map((f) => f.id),
    ...Object.values(COUNTRY_CENTROIDS).map((c) => c.region),
  ];
  const missing = [...new Set(keys)].filter((k) => !(k in MESSAGES));
  assert.deepEqual(missing, []);
});

test("every text is translated into every language", () => {
  for (const key of Object.keys(MESSAGES)) {
    const english = translate("en", key, 3);
    for (const [lang] of LANGUAGES) {
      const text = translate(lang, key, 3);
      assert.ok(text.trim(), `${key} is empty in ${lang}`);
      assert.equal(text.includes("3"), english.includes("3"), `${key} loses its number in ${lang}`);
    }
  }
});

test("the browser language is matched by its base", () => {
  assert.equal(pickLanguage(["pt-BR", "en"]), "pt");
  assert.equal(pickLanguage(["xx"]), "en");
});
