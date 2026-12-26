import { NextResponse } from "next/server";
import { syncMultiFieldFromOpenSources } from "@/lib/ingest/multi-field";
import { getDirectoryStats } from "@/lib/queries";

export async function POST(request: Request) {
  try {
    let field = "ALL";
    const text = await request.text();
    if (text.trim()) {
      const body = JSON.parse(text) as { field?: string };
      if (body.field) field = body.field;
    }

    const summary = await syncMultiFieldFromOpenSources(field);
    const stats = getDirectoryStats();
    return NextResponse.json({ ok: true, summary, stats });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Sync failed",
      },
      { status: 500 }
    );
  }
}
