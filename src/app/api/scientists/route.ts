import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { searchScientists } from "@/lib/queries";

export async function GET(request: NextRequest) {
  await ensureSeeded();
  const sp = request.nextUrl.searchParams;
  const q = sp.get("q") || undefined;
  const field = sp.get("field") || undefined;
  const role = sp.get("role") || undefined;
  const country = sp.get("country") || undefined;
  const subfield = sp.get("subfield") || undefined;
  const degree = sp.get("degree") || undefined;
  const hasVacancy = sp.get("hasVacancy") === "true";
  const sort = (sp.get("sort") as "vacancies" | "updated" | "name") || "vacancies";
  const page = Number(sp.get("page") || "1") || 1;
  const limit = Number(sp.get("limit") || "24") || 24;

  const data = searchScientists({
    q,
    field,
    role,
    country,
    subfield,
    degree,
    hasVacancy,
    sort,
    page,
    limit,
  });

  return NextResponse.json(data);
}
