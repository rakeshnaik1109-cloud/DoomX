import { crawlScientistWebpages } from "../src/lib/crawler/monitor";
import { ensureSeeded, syncPhysicsFromOpenSources } from "../src/lib/ingest/physics";
import { getDirectoryStats } from "../src/lib/queries";

async function main() {
  const limitArg = Number(process.argv[2] || "12") || 12;
  await ensureSeeded();

  console.log("1) Refreshing open Physics sources (INSPIRE-HEP + ORCID)...");
  const sync = await syncPhysicsFromOpenSources();
  console.log("Sync result:", sync);

  console.log(`2) Running webpage diff monitor on up to ${limitArg} lab URLs...`);
  const crawl = await crawlScientistWebpages({ limit: limitArg });
  console.log("Crawl result:", {
    checked: crawl.checked,
    changed: crawl.changed,
    unchanged: crawl.unchanged,
    unreachable: crawl.unreachable,
    vacanciesExtracted: crawl.vacanciesExtracted,
  });

  console.log("Updated directory stats:", getDirectoryStats());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
