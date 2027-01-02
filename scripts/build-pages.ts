import fs from "node:fs";
import path from "node:path";
import { buildSync } from "esbuild";
import { LANGUAGES, translate } from "../site/i18n";
import type { SiteData, SiteScientist, SiteUpdate, SiteVacancy } from "../site/types";
import { getDb } from "../src/lib/db";
import { closeStaleVacancies } from "../src/lib/maintenance";
import { ACADEMIC_FIELDS, COUNTRY_CENTROIDS } from "../src/lib/physics-taxonomy";
import { getCountryBreakdown, getDirectoryStats, getRecentWebpageUpdates } from "../src/lib/queries";
import { buildVacancyFeed, escapeXml, feedSlug } from "../src/lib/shared/feed";

const ROOT = process.cwd();
const OUT = path.resolve(ROOT, process.env.DOOMX_OUT_DIR || "pages-dist");
const SITE_URL = (
  process.env.DOOMX_SITE_URL || "https://rakeshnaik1109-cloud.github.io/DoomX/"
).replace(/\/*$/, "/");
/** Publishing a nearly empty directory would be worse than keeping the last one. */
const MIN_SCIENTISTS = Number(process.env.DOOMX_MIN_SCIENTISTS ?? 500);

const write = (name: string, content: string) => {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

/** Missing values are left out of data.json; most profiles have several. */
const withoutNulls = (_key: string, value: unknown) => (value === null ? undefined : value);

const db = getDb();
closeStaleVacancies();

const scientists = db
  .prepare(
    `SELECT id, name, title, primary_field, subfields, institution_name, country, country_code, city,
            orcid, email, email_kind, COALESCE(lab_url, homepage_url) AS lab_url, research_summary
     FROM scientists ORDER BY (lab_url IS NULL), name`
  )
  .all<Omit<SiteScientist, "subfields"> & { subfields: string }>()
  .map((s): SiteScientist => {
    let subfields: string[] = [];
    try {
      subfields = JSON.parse(s.subfields);
    } catch {
      // leave empty
    }
    return { ...s, subfields, research_summary: s.research_summary?.slice(0, 420) ?? null };
  });

if (scientists.length < MIN_SCIENTISTS) {
  console.error(
    `Only ${scientists.length} scientists in the database (expected at least ${MIN_SCIENTISTS}). ` +
      "Not building. Run `npm run crawl` first, or set DOOMX_MIN_SCIENTISTS."
  );
  process.exit(1);
}

const vacancies = db
  .prepare(
    `SELECT id, scientist_id, scientist_name, institution_name, title, degree_level, field, subfield,
            country, country_code, city, description, funding_info, deadline, apply_url, source_url,
            source, detected_at
     FROM vacancies WHERE status = 'open' ORDER BY detected_at DESC`
  )
  .all<SiteVacancy>()
  .map((v) => ({ ...v, description: v.description.slice(0, 900) }));

const updates: SiteUpdate[] = getRecentWebpageUpdates(300).map((u) => ({
  scientist_id: u.scientist_id,
  scientist_name: u.scientist_name,
  institution_name: u.institution_name,
  url: u.url,
  update_type: u.update_type,
  summary: u.summary,
  detected_at: u.detected_at,
}));

// Feeds keep a stable address even while a category has no openings.
const regionOf = (v: SiteVacancy) => COUNTRY_CENTROIDS[v.country_code]?.region;
const regions = [...new Set(Object.values(COUNTRY_CENTROIDS).map((c) => c.region))].sort();
const feeds: Array<SiteData["feeds"][number] & { match: (v: SiteVacancy) => boolean }> = [
  { slug: "all", label: "All openings", match: () => true },
  ...["PhD", "PostDoc", "Master", "Research Assistant", "Faculty"].map((level) => ({
    slug: feedSlug(level),
    label: level,
    match: (v: SiteVacancy) => v.degree_level === level,
  })),
  ...ACADEMIC_FIELDS.map((f) => ({
    slug: feedSlug(f.id),
    label: f.id,
    match: (v: SiteVacancy) => v.field === f.id,
  })),
  ...regions.map((region) => ({
    slug: feedSlug(region),
    label: region,
    region,
    match: (v: SiteVacancy) => regionOf(v) === region,
  })),
];

const data: SiteData = {
  generatedAt: new Date().toISOString(),
  stats: getDirectoryStats(),
  centroids: COUNTRY_CENTROIDS,
  countries: getCountryBreakdown("ALL"),
  scientists,
  vacancies,
  updates,
  feeds: feeds.map(({ slug, label, region }) => ({ slug, label, region })),
};

fs.rmSync(OUT, { recursive: true, force: true });
write(".nojekyll", "");
write("data.json", JSON.stringify(data, withoutNulls));
for (const feed of feeds) {
  write(
    `feeds/${feed.slug}.xml`,
    buildVacancyFeed({
      title: `DoomX Academia: ${feed.label}`,
      siteUrl: `${SITE_URL}#vacancies`,
      selfUrl: `${SITE_URL}feeds/${feed.slug}.xml`,
      vacancies: vacancies.filter(feed.match).slice(0, 60),
    })
  );
}

buildSync({
  entryPoints: [path.join(ROOT, "site/app.ts")],
  outfile: path.join(OUT, "app.js"),
  bundle: true,
  minify: true,
  target: "es2022",
  charset: "utf8",
});

// Fonts are served from here: Google's servers are slow or blocked in places.
const FONTS = [
  ["serif", "Newsreader", "newsreader", "200 800"],
  ["sans", "Plus Jakarta Sans", "plus-jakarta-sans", "200 800"],
  ["mono", "JetBrains Mono", "jetbrains-mono", "100 800"],
] as const;
const RANGES = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext": "U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
};
let fontCss = "";
for (const [, family, pkg, weights] of FONTS) {
  for (const [subset, range] of Object.entries(RANGES)) {
    const file = `${pkg}-${subset}-wght-normal.woff2`;
    fs.mkdirSync(path.join(OUT, "fonts"), { recursive: true });
    fs.copyFileSync(
      path.join(ROOT, "node_modules/@fontsource-variable", pkg, "files", file),
      path.join(OUT, "fonts", file)
    );
    fontCss += `@font-face{font-family:"${family}";font-weight:${weights};font-display:swap;src:url(./fonts/${file}) format("woff2");unicode-range:${range}}\n`;
  }
}
const fontVars = `:root{--font-serif:"Newsreader",Georgia,serif;--font-sans:"Plus Jakarta Sans",system-ui,sans-serif;--font-mono:"JetBrains Mono",ui-monospace,monospace}\n`;
write(
  "styles.css",
  fontCss +
    fontVars +
    fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8") +
    fs.readFileSync(path.join(ROOT, "site/site.css"), "utf8")
);

// One page per language. Each already contains the newest openings, for search
// engines, slow connections and browsers without JavaScript; the app replaces them.
const template = fs.readFileSync(path.join(ROOT, "site/index.html"), "utf8");
const pageUrl = (lang: string) => (lang === "en" ? SITE_URL : `${SITE_URL}${lang}/`);
const alternates = [
  ...LANGUAGES.map(([code]) => `<link rel="alternate" hreflang="${code}" href="${pageUrl(code)}">`),
  `<link rel="alternate" hreflang="x-default" href="${SITE_URL}">`,
].join("\n");
const webLink = (v: SiteVacancy) =>
  [v.apply_url, v.source_url].find((u) => /^https?:\/\//i.test(u ?? "")) ?? SITE_URL;

for (const [lang] of LANGUAGES) {
  const t = (key: string) => escapeXml(translate(lang, key));
  const list = vacancies
    .slice(0, 60)
    .map(
      (v) =>
        `<li><a class="inline-link" href="${escapeXml(webLink(v))}" rel="noopener" dir="auto">${escapeXml(v.title)}</a> ${t(v.degree_level)} · ${escapeXml([v.institution_name, v.country].filter(Boolean).join(", "))}</li>`
    )
    .join("\n");
  const page = template
    .replace('<html lang="en"', `<html lang="${lang}"${lang === "ar" ? ' dir="rtl"' : ""}`)
    .replace(/<title>.*<\/title>/, () => `<title>${t("title")} – DoomX Academia</title>`)
    .replace(/(name="description" content=")[^"]*/, (_m, start) => start + t("subtitle"))
    .replace(/(property="og:title" content=")[^"]*/, (_m, start) => start + t("title"))
    .replace(/(property="og:description" content=")[^"]*/, (_m, start) => start + t("subtitle"))
    .replace(
      "</head>",
      () =>
        `<link rel="canonical" href="${pageUrl(lang)}">\n<meta property="og:url" content="${pageUrl(lang)}">\n${alternates}\n</head>`
    )
    .replace(
      /<p class="panel" role="status">.*?<\/p>/,
      () =>
        `<h1 class="page-title">${t("title")}</h1><p class="page-subtitle">${t("subtitle")}</p><h2 class="panel-title">${t("stat_openings")}</h2><ul class="plain-list">${list}</ul>`
    );
  if (lang === "en") write("index.html", page);
  else write(`${lang}/index.html`, page.replaceAll('"./', '"../'));
}
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${LANGUAGES.map(
    ([code]) => `<url><loc>${pageUrl(code)}</loc><lastmod>${data.generatedAt}</lastmod></url>`
  ).join("\n")}\n</urlset>\n`
);

for (const file of ["icon.svg", "manifest.webmanifest"]) {
  fs.copyFileSync(path.join(ROOT, "site", file), path.join(OUT, file));
}

console.log(
  `Built ${path.relative(ROOT, OUT)}: ${scientists.length} scientists, ${vacancies.length} open positions, ${feeds.length} feeds.`
);
