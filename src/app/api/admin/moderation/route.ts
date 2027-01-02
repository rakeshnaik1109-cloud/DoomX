import { NextResponse, connection } from "next/server";
import { readJsonBody, requireAdmin, requireSameOrigin } from "@/lib/api-guard";
import { listModerationQueue, reviewModerationItem } from "@/lib/moderation";

export async function GET(request: Request) {
  await connection();
  const denied = requireAdmin(request);
  if (denied) return denied;
  return NextResponse.json({ items: listModerationQueue() });
}

/** Body: { "id": "mod_…", "decision": "approve" | "reject" } */
export async function POST(request: Request) {
  const denied = requireSameOrigin(request) ?? requireAdmin(request);
  if (denied) return denied;
  const parsed = await readJsonBody(request);
  if ("response" in parsed) return parsed.response;
  const { id, decision } = parsed.body;
  if (typeof id !== "string" || (decision !== "approve" && decision !== "reject")) {
    return NextResponse.json(
      { ok: false, error: "Send an id and a decision of approve or reject." },
      { status: 400 }
    );
  }
  const result = reviewModerationItem(id, decision);
  return NextResponse.json(result, { status: result.ok ? 200 : 409 });
}
