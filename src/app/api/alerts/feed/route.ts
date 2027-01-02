import { NextRequest, NextResponse, connection } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { searchVacancies } from "@/lib/queries";
import { buildVacancyFeed } from "@/lib/shared/feed";

export async function GET(request: NextRequest) {
  await connection();
  await ensureSeeded();

  const sp = request.nextUrl.searchParams;
  const field = sp.get("field") || "ALL";
  const subfield = sp.get("subfield") || "ALL";
  const country = sp.get("country") || "ALL";
  const degree = sp.get("degree") || "ALL";
  const format = sp.get("format") || "json";

  const result = searchVacancies({
    field,
    subfield,
    country,
    degree,
    status: "open",
    limit: 30,
  });

  if (format === "rss") {
    // Behind a proxy the request URL is the internal one, so the public address is configurable.
    const origin = (process.env.DOOMX_SITE_URL || request.nextUrl.origin).replace(/\/+$/, "");
    const rss = buildVacancyFeed({
      title: `DoomX Academia Alerts (${field} · ${degree} · ${country})`,
      siteUrl: `${origin}/vacancies`,
      selfUrl: `${origin}${request.nextUrl.pathname}${request.nextUrl.search}`,
      vacancies: result.vacancies,
    });

    return new NextResponse(rss, {
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
      },
    });
  }

  return NextResponse.json({
    filters: { field, subfield, country, degree },
    total: result.total,
    vacancies: result.vacancies,
  });
}
