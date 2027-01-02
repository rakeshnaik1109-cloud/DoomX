import fs from "node:fs";
import zlib from "node:zlib";
import { getDb } from "../../src/lib/db";
import { syncGlobalUniversityFaculty } from "../../src/lib/ingest/global-universities";
import { syncOrcidResearchers } from "../../src/lib/ingest/orcid-researchers";
import { tidyAfterSync } from "../../src/lib/maintenance";
async function main() {
  const t = Date.now();
  const show = (label: string, sql: string) => {
    console.log("## " + label);
    for (const row of getDb().prepare(sql).all<Record<string, unknown>>()) console.log(" " + Object.values(row).join(" | "));
  };
  const [orcid, global] = await Promise.all([
    syncOrcidResearchers({ budget: 2400, topics: 1 }),
    syncGlobalUniversityFaculty().then((r) => (console.log("GLOBAL", Math.round((Date.now() - t) / 1000) + "s"), r)),
  ]);
  console.log("RESULT", JSON.stringify({ orcid, global }), Math.round((Date.now() - t) / 1000) + "s");
  show("before tidy", "SELECT source, COUNT(*) n FROM scientists GROUP BY 1");
  console.log(JSON.stringify(tidyAfterSync()));
  show("after tidy", "SELECT source, COUNT(*) n FROM scientists GROUP BY 1");
  show("countries", "SELECT country, COUNT(*) n FROM scientists GROUP BY 1 ORDER BY 2 DESC LIMIT 15");
  show("institutions", "SELECT institution_name, COUNT(*) n, COUNT(DISTINCT primary_field) f FROM scientists GROUP BY 1 ORDER BY 2 DESC LIMIT 110");
  show("fields", "SELECT primary_field, COUNT(*) n FROM scientists GROUP BY 1 ORDER BY 2 DESC");
  show("two ids", "SELECT institution_name, COUNT(DISTINCT institution_id) n FROM scientists GROUP BY 1, country_code HAVING n > 1");
  const z = zlib.brotliCompressSync(fs.readFileSync("data/global-faculty-snapshot.json")).toString("base64");
  for (let i = 0; i < z.length; i += 6000) console.log("Z " + z.slice(i, i + 6000));
}
main();
