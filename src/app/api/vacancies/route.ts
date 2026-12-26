import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { searchVacancies } from "@/lib/queries";

export async function GET(request: NextRequest) {
  await ensureSeeded();
  const sp = request.nextUrl.searchParams;
  const q = sp.get("q") || undefined;
  const field = sp.get("field") || undefined;
  const degree = sp.get("degree") || undefined;
  const country = sp.get("country") || undefined;
  const subfield = sp.get("subfield") || undefined;
  const status = (sp.get("status") as "open" | "closed" | "all") || "open";
  const sort = (sp.get("sort") as "recent" | "deadline") || "recent";
  const page = Number(sp.get("page") || "1") || 1;
  const limit = Number(sp.get("limit") || "24") || 24;

  const data = searchVacancies({
    q,
    field,
    degree,
    country,
    subfield,
    status,
    sort,
    page,
    limit,
  });

  return NextResponse.json(data);
}
