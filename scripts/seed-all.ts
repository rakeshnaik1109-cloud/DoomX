import { syncMultiFieldFromOpenSources } from "../src/lib/ingest/multi-field";
import { getCountryBreakdown, getDirectoryStats } from "../src/lib/queries";

async function main() {
  const fieldArg = process.argv[2] || "ALL";
  console.log(`Syncing global scientists & vacancies for field: ${fieldArg}...`);
  const summary = await syncMultiFieldFromOpenSources(fieldArg);
  console.log("Multi-field sync summary:", summary);
  console.log("Directory stats:", getDirectoryStats());
  console.log("Top countries:", getCountryBreakdown().slice(0, 12));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
