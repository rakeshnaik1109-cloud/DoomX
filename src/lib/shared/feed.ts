export interface FeedVacancy {
  id: string;
  title: string;
  degree_level: string;
  field: string;
  subfield: string;
  institution_name: string | null;
  country: string;
  description: string;
  deadline: string | null;
  apply_url: string | null;
  source_url: string | null;
  detected_at: string;
}

/** Escapes text for XML and drops control characters XML does not allow. */
export function escapeXml(text: string): string {
  return text
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildVacancyFeed(opts: {
  title: string;
  siteUrl: string;
  selfUrl: string;
  vacancies: FeedVacancy[];
}): string {
  const items = opts.vacancies.map((v) => {
    const where = [v.institution_name, v.country].filter(Boolean).join(", ");
    const about = [
      `${v.field} · ${v.subfield}`,
      v.deadline ? `Deadline: ${v.deadline.slice(0, 10)}` : "",
      v.description.slice(0, 400),
    ]
      .filter(Boolean)
      .join(". ");
    return `    <item>
      <title>${escapeXml(`[${v.degree_level}] ${v.title} – ${where}`)}</title>
      <link>${escapeXml([v.apply_url, v.source_url].find((u) => /^https?:/i.test(u ?? "")) ?? opts.siteUrl)}</link>
      <guid isPermaLink="false">${escapeXml(`${v.id}@${v.detected_at.slice(0, 10)}`)}</guid>
      <pubDate>${new Date(v.detected_at).toUTCString()}</pubDate>
      <description>${escapeXml(about)}</description>
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(opts.title)}</title>
    <link>${escapeXml(opts.siteUrl)}</link>
    <atom:link href="${escapeXml(opts.selfUrl)}" rel="self" type="application/rss+xml"/>
    <description>Open PhD, postdoc, Master and faculty positions tracked by DoomX Academia</description>
    <ttl>360</ttl>
${items.join("\n")}
  </channel>
</rss>
`;
}

export const feedSlug = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
