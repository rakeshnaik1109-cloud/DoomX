import { NextResponse, connection } from "next/server";
import { crawlScientistWebpages } from "@/lib/crawler/monitor";
import { ensureSeeded } from "@/lib/ingest/physics";
import { getLastMonitorRun } from "@/lib/queries";

export async function GET() {
  await connection();
  await ensureSeeded();
  const lastRun = getLastMonitorRun();
  return NextResponse.json({ lastRun });
}

export async function POST(request: Request) {
  await ensureSeeded();
  try {
    let scientistId: string | undefined;
    let limit = 8;

    const text = await request.text();
    if (text.trim()) {
      const body = JSON.parse(text) as { scientistId?: string; limit?: number };
      scientistId = body.scientistId || undefined;
      if (typeof body.limit === "number") {
        limit = body.limit;
      }
    }

    const summary = await crawlScientistWebpages({ scientistId, limit });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Crawl failed",
      },
      { status: 500 }
    );
  }
}
