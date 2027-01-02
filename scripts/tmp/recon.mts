import { getDb } from "../../src/lib/db";
import { syncOrcidResearchers } from "../../src/lib/ingest/orcid-researchers";
async function main() {
  const t = Date.now();
  const r = await syncOrcidResearchers({ budget: 1200, topics: 1 });
  console.log("RESULT", JSON.stringify(r), Math.round((Date.now() - t) / 1000) + "s");
  const db = getDb();
  const show = (label: string, sql: string) => {
    console.log("## " + label);
    for (const row of db.prepare(sql).all<Record<string, unknown>>()) console.log(" " + Object.values(row).join(" | "));
  };
  show("countries", "SELECT country, COUNT(*) n FROM scientists GROUP BY 1 ORDER BY 2 DESC LIMIT 12");
  show("institutions", "SELECT institution_name, COUNT(*) n FROM scientists GROUP BY 1 ORDER BY 2 DESC LIMIT 25");
  show("fields", "SELECT primary_field, COUNT(*) n FROM scientists GROUP BY 1 ORDER BY 2 DESC");
  show("sample", "SELECT name, title, primary_field, subfields, institution_name, homepage_url, substr(research_summary,1,170) s FROM scientists ORDER BY orcid LIMIT 60");
  show("progress", "SELECT * FROM search_progress");
}
main();
