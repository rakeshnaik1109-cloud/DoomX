import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { getScientistById } from "@/lib/queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);
  const data = getScientistById(decodedId);
  if (!data) {
    return NextResponse.json({ error: "Scientist not found" }, { status: 404 });
  }
  return NextResponse.json(data);
}
