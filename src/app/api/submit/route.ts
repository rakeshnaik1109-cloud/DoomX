import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { createCommunitySubmission } from "@/lib/queries";
import type { DegreeLevel } from "@/lib/types";

export async function POST(request: Request) {
  await ensureSeeded();
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const scientistName = String(body.scientistName || "").trim();
    const institutionName = String(body.institutionName || "").trim();
    const country = String(body.country || "").trim();
    const countryCode = String(body.countryCode || "").trim().toUpperCase();
    const subfield = String(body.subfield || "High Energy & Particle Physics").trim();
    const homepageUrl = String(body.homepageUrl || "").trim();

    if (!scientistName || !institutionName || !country || !countryCode || !homepageUrl) {
      return NextResponse.json(
        {
          error:
            "Missing required fields: scientistName, institutionName, country, countryCode, homepageUrl.",
        },
        { status: 400 }
      );
    }

    try {
      new URL(homepageUrl);
    } catch {
      return NextResponse.json(
        { error: "Please provide a valid URL starting with http:// or https://." },
        { status: 400 }
      );
    }

    const result = createCommunitySubmission({
      scientistName,
      title: body.title ? String(body.title).trim() : undefined,
      field: body.field ? String(body.field).trim() : "Physics",
      institutionName,
      country,
      countryCode,
      city: body.city ? String(body.city).trim() : undefined,
      subfield,
      homepageUrl,
      email: body.email ? String(body.email).trim() : undefined,
      orcid: body.orcid ? String(body.orcid).trim() : undefined,
      researchSummary: body.researchSummary ? String(body.researchSummary).trim() : undefined,
      vacancyTitle: body.vacancyTitle ? String(body.vacancyTitle).trim() : undefined,
      vacancyDegree: (body.vacancyDegree as DegreeLevel) || undefined,
      vacancyDeadline: body.vacancyDeadline ? String(body.vacancyDeadline).trim() : undefined,
      vacancyDescription: body.vacancyDescription
        ? String(body.vacancyDescription).trim()
        : undefined,
      vacancyApplyUrl: body.vacancyApplyUrl ? String(body.vacancyApplyUrl).trim() : undefined,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid submission payload" },
      { status: 400 }
    );
  }
}
