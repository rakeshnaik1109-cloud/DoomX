import { crawlScientistWebpages } from "../src/lib/crawler/monitor";
import { checkpointAndCloseDb } from "../src/lib/db";
import { syncMultiFieldFromOpenSources } from "../src/lib/ingest/multi-field";
import { reconcileInspireVacancies, tidyAfterSync } from "../src/lib/maintenance";
import { getDirectoryStats } from "../src/lib/queries";

async function main() {
  const limit = Number(process.argv[2]) || 1800;

  console.log("1) Refreshing open academic sources...");
  try {
    console.log(await syncMultiFieldFromOpenSources("ALL"));
  } catch (err) {
    // The saved directory is still good; go on and check its pages.
    console.error("Sync failed, continuing with saved data:", err);
  }
  console.log("Tidy-up:", tidyAfterSync());

  console.log(`2) Checking up to ${limit} lab pages for changes and openings...`);
  const crawl = await crawlScientistWebpages({ limit, concurrency: 12, timeBudgetMs: 12 * 60_000 });
  console.log({ ...crawl, outcomes: undefined });

  console.log("3) Confirming older listings are still open...");
  console.log(await reconcileInspireVacancies());

  console.log("Directory:", getDirectoryStats());
  checkpointAndCloseDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
