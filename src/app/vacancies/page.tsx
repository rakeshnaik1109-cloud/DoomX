import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { VacanciesExplorer } from "@/components/VacanciesExplorer";
import { ensureSeeded } from "@/lib/ingest/physics";
import { getDirectoryStats, searchVacancies } from "@/lib/queries";

export const metadata: Metadata = {
  title: "PhD, PostDoc & Master Physics Vacancies — DoomX Academia",
  description:
    "Filter live open PhD, PostDoc, Master, and Faculty positions in Physics across countries and research subfields.",
};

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

async function VacanciesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await ensureSeeded();
  const sp = await searchParams;

  const q = getParam(sp, "q");
  const degree = getParam(sp, "degree", "ALL");
  const country = getParam(sp, "country", "ALL");
  const subfield = getParam(sp, "subfield", "ALL");
  const sort = (getParam(sp, "sort", "recent") as "recent" | "deadline") || "recent";
  const page = Math.max(1, Number(getParam(sp, "page", "1")) || 1);

  const stats = getDirectoryStats();
  const initialData = searchVacancies({
    q: q || undefined,
    degree,
    country,
    subfield,
    status: "open",
    sort,
    page,
    limit: 20,
  });

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-top">
            <div>
              <div className="hero-kicker">Live Academic Opportunities</div>
              <h1 className="page-title">
                Global PhD, PostDoc &amp; Master Physics Vacancies
              </h1>
              <p className="page-subtitle">
                Every open position is linked directly to its host institution,
                country, physics subfield, and supervising scientist profile.
              </p>
            </div>
            <Link href="/submit" className="btn btn-primary" id="vac-cta-submit">
              + Post Lab Vacancy
            </Link>
          </div>

          <div className="stats-strip">
            <div className="stat-card">
              <div className="stat-value">{stats.total_open_vacancies}</div>
              <div className="stat-label">Total Open Vacancies</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.phd_vacancies}</div>
              <div className="stat-label">PhD Opportunities</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.postdoc_vacancies}</div>
              <div className="stat-label">PostDoc Fellowships</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{stats.master_vacancies}</div>
              <div className="stat-label">Master Positions</div>
            </div>
          </div>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <VacanciesExplorer
            initialData={initialData}
            initialFilters={{ q, degree, country, subfield, sort, page }}
          />
        </div>
      </main>
    </>
  );
}

export default function VacanciesPage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading global Physics vacancies...</div>
          </div>
        </main>
      }
    >
      <VacanciesContent searchParams={searchParams} />
    </Suspense>
  );
}
