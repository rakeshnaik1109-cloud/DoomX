import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { claimScientistProfile } from "@/lib/queries";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSeeded();
  const { id } = await context.params;
  const decodedId = decodeURIComponent(id);

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const labUrl = body.labUrl ? String(body.labUrl).trim() : undefined;
    if (labUrl) {
      try {
        new URL(labUrl);
      } catch {
        return NextResponse.json(
          { error: "Lab URL must be a valid http:// or https:// URL." },
          { status: 400 }
        );
      }
    }

    const updated = claimScientistProfile(decodedId, {
      title: body.title ? String(body.title) : undefined,
      labUrl,
      email: body.email ? String(body.email) : undefined,
      orcid: body.orcid ? String(body.orcid) : undefined,
      researchSummary: body.researchSummary ? String(body.researchSummary) : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: "Scientist not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, scientist: updated.scientist });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not update profile" },
      { status: 400 }
    );
  }
}
