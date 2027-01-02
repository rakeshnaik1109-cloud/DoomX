import { listModerationQueue, reviewModerationItem } from "../src/lib/moderation";

const [action = "list", id] = process.argv.slice(2);

if (action === "list") {
  const items = listModerationQueue();
  console.log(items.length ? `${items.length} waiting for review:` : "Nothing is waiting for review.");
  for (const item of items) {
    console.log(`\n${item.id}  ${item.kind}  ${item.created_at.slice(0, 16)}  ${item.scientist_id ?? ""}`);
    for (const [key, value] of Object.entries(item.payload)) console.log(`  ${key}: ${value}`);
  }
} else if ((action === "approve" || action === "reject") && id) {
  const result = reviewModerationItem(id, action);
  console.log(result.ok ? `Done: ${action} ${id}` : result.error);
  if (!result.ok) process.exitCode = 1;
} else {
  console.error("Usage: npm run moderate [list | approve <id> | reject <id>]");
  process.exitCode = 1;
}
