import { NextResponse } from "next/server";
import { readJsonBody, requireAdmin, requireSameOrigin } from "@/lib/api-guard";
import { syncMultiFieldFromOpenSources } from "@/lib/ingest/multi-field";
import { tidyAfterSync } from "@/lib/maintenance";
import { ACADEMIC_FIELDS } from "@/lib/physics-taxonomy";
import { getDirectoryStats } from "@/lib/queries";

export async function POST(request: Request) {
  const denied = requireSameOrigin(request) ?? requireAdmin(request);
  if (denied) return denied;
  const parsed = await readJsonBody(request);
  if ("response" in parsed) return parsed.response;
  const field = parsed.body.field ?? "ALL";
  if (field !== "ALL" && !ACADEMIC_FIELDS.some((f) => f.id === field)) {
    return NextResponse.json({ ok: false, error: "Unknown field." }, { status: 400 });
  }
  try {
    const summary = await syncMultiFieldFromOpenSources(String(field));
    const tidy = tidyAfterSync();
    return NextResponse.json({ ok: true, summary, tidy, stats: getDirectoryStats() });
  } catch (err) {
    console.error("Sync failed:", err);
    return NextResponse.json({ ok: false, error: "The sync failed." }, { status: 500 });
  }
}
