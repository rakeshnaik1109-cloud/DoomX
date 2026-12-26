import { NextResponse } from "next/server";
import { syncPhysicsFromOpenSources } from "@/lib/ingest/physics";
import { getDirectoryStats } from "@/lib/queries";

export async function POST() {
  try {
    const summary = await syncPhysicsFromOpenSources();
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
