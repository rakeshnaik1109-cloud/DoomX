import { NextResponse } from "next/server";
import { rateLimit, readJsonBody, requireSameOrigin } from "@/lib/api-guard";
import { queueForReview } from "@/lib/moderation";
import { parseSubmission } from "@/lib/validation";

export async function POST(request: Request) {
  const denied = requireSameOrigin(request) ?? rateLimit(request, "submit", 5, 100);
  if (denied) return denied;
  const parsed = await readJsonBody(request);
  if ("response" in parsed) return parsed.response;
  const input = parseSubmission(parsed.body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });

  const queued = queueForReview("submission", input.value);
  if ("error" in queued) return NextResponse.json(queued, { status: 503 });
  return NextResponse.json({ ok: true, status: "pending_review" }, { status: 202 });
}
