import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ScientistsExplorer } from "@/components/ScientistsExplorer";
import { ensureSeeded } from "@/lib/ingest/physics";
import { getDirectoryStats, searchScientists } from "@/lib/queries";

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
  const country = getParam(sp, "country", "ALL");
  const subfield = getParam(sp, "subfield", "ALL");
  const degree = getParam(sp, "degree", "ALL");
  const hasVacancy = getParam(sp, "hasVacancy") === "true";
  const sort =
    (getParam(sp, "sort", "vacancies") as "vacancies" | "updated" | "name") ||
    "vacancies";
  const page = Math.max(1, Number(getParam(sp, "page", "1")) || 1);

  const stats = getDirectoryStats();
  const initialData = searchScientists({
    q: q || undefined,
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
                Phase 1 &amp; 2 · Global Physics Index
              </div>
              <h1 className="page-title">
                Every Physicist &amp; Open Academic Position, Unified
              </h1>
              <p className="page-subtitle">
                Continuously indexing physics researchers, university lab webpages,
                and open PhD, PostDoc, and Master vacancies across the globe—searchable
                by country, subfield, and degree level.
              </p>
            </div>
            <div className="card-links">
              <Link href="/vacancies" className="btn btn-primary" id="hero-cta-vacancies">
                Browse {stats.total_open_vacancies} Open Vacancies →
              </Link>
              <Link href="/submit" className="btn btn-secondary" id="hero-cta-submit">
                + Register Lab Webpage
              </Link>
            </div>
          </div>

          <div className="stats-strip">
            <div className="stat-card">
              <div className="stat-value">{stats.total_scientists}</div>
              <div className="stat-label">Physicists Indexed</div>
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
            initialFilters={{
              q,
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
            <div className="panel">Loading Global Physics Directory...</div>
          </div>
        </main>
      }
    >
      <ScientistsDirectoryContent searchParams={searchParams} />
    </Suspense>
  );
}
