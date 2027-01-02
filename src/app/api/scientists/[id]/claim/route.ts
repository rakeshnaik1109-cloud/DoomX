import { NextResponse } from "next/server";
import { rateLimit, readJsonBody, requireSameOrigin } from "@/lib/api-guard";
import { ensureSeeded } from "@/lib/ingest/physics";
import { queueForReview } from "@/lib/moderation";
import { getScientistById } from "@/lib/queries";
import { parseClaim } from "@/lib/validation";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = requireSameOrigin(request) ?? rateLimit(request, "claim", 5, 100);
  if (denied) return denied;
  const parsed = await readJsonBody(request);
  if ("response" in parsed) return parsed.response;

  await ensureSeeded();
  const { id } = await context.params;
  const scientist = getScientistById(decodeURIComponent(id))?.scientist;
  if (!scientist) return NextResponse.json({ error: "Scientist not found" }, { status: 404 });

  const input = parseClaim(parsed.body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });

  const queued = queueForReview("claim", input.value, scientist.id);
  if ("error" in queued) return NextResponse.json(queued, { status: 503 });
  return NextResponse.json({ ok: true, status: "pending_review" }, { status: 202 });
}
