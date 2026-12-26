import { NextRequest, NextResponse, connection } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import { searchVacancies } from "@/lib/queries";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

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
    const itemsXml = result.vacancies
      .map((v) => {
        const link = v.apply_url || v.source_url || "http://localhost:3000/vacancies";
        return `
    <item>
      <title>${escapeXml(`[${v.degree_level}] ${v.title} — ${v.institution_name || v.country}`)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">${escapeXml(v.id)}</guid>
      <pubDate>${new Date(v.updated_at).toUTCString()}</pubDate>
      <description>${escapeXml(`${v.field} · ${v.subfield} · ${v.country}. ${v.description.slice(0, 350)}`)}</description>
    </item>`;
      })
      .join("");

    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(`DoomX Academia Alerts (${field} · ${degree} · ${country})`)}</title>
    <link>http://localhost:3000/vacancies</link>
    <description>Live academic PhD, PostDoc, and Master vacancy feed from DoomX Academia</description>${itemsXml}
  </channel>
</rss>`;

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
