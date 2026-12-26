import { syncPhysicsFromOpenSources } from "../src/lib/ingest/physics";
import { getCountryBreakdown, getDirectoryStats } from "../src/lib/queries";

async function main() {
  console.log("Syncing global Physics scientists, institutions, and vacancies...");
  const summary = await syncPhysicsFromOpenSources();
  console.log("Sync summary:", summary);
  console.log("Directory stats:", getDirectoryStats());
  console.log("Top countries:", getCountryBreakdown().slice(0, 12));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
