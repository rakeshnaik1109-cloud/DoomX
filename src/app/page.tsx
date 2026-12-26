import { cookies } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ScientistsExplorer } from "@/components/ScientistsExplorer";
import { ensureSeeded } from "@/lib/ingest/physics";
import {
  getDirectoryStats,
  getWatchlistData,
  searchScientists,
} from "@/lib/queries";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getParam(
  sp: Record<string, string | string[] | undefined>,
  key: string,
  fallback = ""
): string {
  const val = sp[key];
  if (Array.isArray(val)) return val[0] ?? fallback;
  return val ?? fallback;
}

async function ScientistsDirectoryContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await ensureSeeded();
  const sp = await searchParams;

  const q = getParam(sp, "q");
  const field = getParam(sp, "field", "ALL");
  const country = getParam(sp, "country", "ALL");
  const subfield = getParam(sp, "subfield", "ALL");
  const degree = getParam(sp, "degree", "ALL");
  const hasVacancy = getParam(sp, "hasVacancy") === "true";
  const sort =
    (getParam(sp, "sort", "vacancies") as "vacancies" | "updated" | "name") ||
    "vacancies";
  const page = Math.max(1, Number(getParam(sp, "page", "1")) || 1);

  const cookieStore = await cookies();
  const sessionKey = cookieStore.get("doomx_uid")?.value || "";
  const bookmarkedIds = sessionKey
    ? getWatchlistData(sessionKey).bookmarkedIds
    : [];

  const stats = getDirectoryStats();
  const initialData = searchScientists({
    q: q || undefined,
    field,
    country,
    subfield,
    degree,
    hasVacancy,
    sort,
    page,
    limit: 24,
  });

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-top">
            <div>
              <div className="hero-kicker">
                Unified Global Academia Platform · All Disciplines Live
              </div>
              <h1 className="page-title">
                Every Scientist &amp; Academic Opening Around the World
              </h1>
              <p className="page-subtitle">
                Indexing researchers across Physics, Computer Science, Biology,
                Chemistry, Mathematics, and Earth Science—with continuous lab
                webpage monitoring and live PhD, PostDoc, and Master vacancy
                filtering.
              </p>
            </div>
            <div className="card-links">
              <Link href="/vacancies" className="btn btn-primary" id="hero-cta-vacancies">
                Browse {stats.total_open_vacancies} Open Vacancies →
              </Link>
              <Link href="/watchlist" className="btn btn-secondary" id="hero-cta-watchlist">
                ★ Watchlist &amp; Alerts
              </Link>
              <Link href="/submit" className="btn btn-secondary" id="hero-cta-submit">
                + Register Lab Webpage
              </Link>
            </div>
          </div>

          <div className="stats-strip">
            <div className="stat-card">
              <div className="stat-value">{stats.total_scientists}</div>
              <div className="stat-label">Scientists Indexed</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.total_countries}</div>
              <div className="stat-label">Countries Represented</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.phd_vacancies}</div>
              <div className="stat-label">Open PhD Vacancies</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.postdoc_vacancies}</div>
              <div className="stat-label">Open PostDoc Positions</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.master_vacancies}</div>
              <div className="stat-label">Open Master Openings</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.recent_updates_count}</div>
              <div className="stat-label">Webpage Updates Logged</div>
            </div>
          </div>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <ScientistsExplorer
            initialData={initialData}
            initialBookmarkedIds={bookmarkedIds}
            initialFilters={{
              q,
              field,
              country,
              subfield,
              degree,
              hasVacancy,
              sort,
              page,
            }}
          />
        </div>
      </main>
    </>
  );
}

export default function HomePage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading Global Scientist Directory...</div>
          </div>
        </main>
      }
    >
      <ScientistsDirectoryContent searchParams={searchParams} />
    </Suspense>
  );
}
