import { NextResponse, connection } from "next/server";
import { readJsonBody, requireAdmin, requireSameOrigin } from "@/lib/api-guard";
import { crawlScientistWebpages } from "@/lib/crawler/monitor";
import { ensureSeeded } from "@/lib/ingest/physics";
import { getLastMonitorRun } from "@/lib/queries";

export async function GET() {
  await connection();
  await ensureSeeded();
  return NextResponse.json({ lastRun: getLastMonitorRun() });
}

export async function POST(request: Request) {
  const denied = requireSameOrigin(request) ?? requireAdmin(request);
  if (denied) return denied;
  const parsed = await readJsonBody(request);
  if ("response" in parsed) return parsed.response;
  await ensureSeeded();
  try {
    const { scientistId, limit } = parsed.body;
    const summary = await crawlScientistWebpages({
      scientistId: typeof scientistId === "string" ? scientistId : undefined,
      limit: typeof limit === "number" ? Math.min(20, limit) : 8,
      timeBudgetMs: 60_000,
    });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    console.error("Crawl failed:", err);
    return NextResponse.json({ ok: false, error: "The crawl failed." }, { status: 500 });
  }
}
