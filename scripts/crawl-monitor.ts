import {
  crawlLabVacanciesBatch,
  crawlScientistWebpages,
} from "../src/lib/crawler/monitor";
import { syncMultiFieldFromOpenSources } from "../src/lib/ingest/multi-field";
import { ensureSeeded } from "../src/lib/ingest/physics";
import { getDirectoryStats } from "../src/lib/queries";

async function main() {
  const limitArg = Number(process.argv[2] || "12") || 12;
  await ensureSeeded();

  console.log("1) Refreshing open academic sources across all fields...");
  const sync = await syncMultiFieldFromOpenSources("ALL");
  console.log("Sync result:", sync);

  console.log("2) Scanning Indian professor lab webpages for PhD/PostDoc/JRF/Intern openings...");
  const indiaLabCrawl = await crawlLabVacanciesBatch({
    countryCode: "IN",
    limit: 120,
    concurrency: 10,
  });
  console.log("India lab vacancy scan:", indiaLabCrawl);

  console.log("3) Scanning global university lab webpages for PhD/PostDoc openings...");
  const globalLabCrawl = await crawlLabVacanciesBatch({
    limit: 80,
    concurrency: 10,
  });
  console.log("Global lab vacancy scan:", globalLabCrawl);

  console.log(`4) Running webpage diff monitor on up to ${limitArg} lab URLs...`);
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
