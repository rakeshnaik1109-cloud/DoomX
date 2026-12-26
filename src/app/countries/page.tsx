import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ensureSeeded } from "@/lib/ingest/physics";
import { COUNTRY_CENTROIDS, countryCodeToFlag } from "@/lib/physics-taxonomy";
import { getCountryBreakdown, getDirectoryStats } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Global Footprint by Country — DoomX Academia",
  description:
    "Explore indexed physicists and open PhD, PostDoc, and Master vacancies across countries and world regions.",
};

async function CountriesContent() {
  await connection();
  await ensureSeeded();
  const stats = getDirectoryStats();
  const countries = getCountryBreakdown();
  const maxScientists = Math.max(1, ...countries.map((c) => c.scientists_count));

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-top">
            <div>
              <div className="hero-kicker">Global Distribution</div>
              <h1 className="page-title">
                Physics Research Footprint Across {stats.total_countries} Countries
              </h1>
              <p className="page-subtitle">
                Select any country to jump directly into its indexed scientists or
                active PhD, PostDoc, and Master vacancies.
              </p>
            </div>
            <Link href="/vacancies" className="btn btn-primary">
              Browse All Open Vacancies →
            </Link>
          </div>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <div className="country-grid">
            {countries.map((c) => {
              const region =
                COUNTRY_CENTROIDS[c.country_code]?.region || "Global";
              const pct = Math.max(
                8,
                Math.round((c.scientists_count / maxScientists) * 100)
              );
              return (
                <article key={c.country_code} className="country-card">
                  <div className="country-card-head">
                    <div>
                      <div className="mono-meta">{region}</div>
                      <h2 className="country-card-title">
                        {countryCodeToFlag(c.country_code)} {c.country}
                      </h2>
                    </div>
                    <span className="country-badge">{c.country_code}</span>
                  </div>

                  <div className="country-bar-track" aria-hidden="true">
                    <div
                      className="country-bar-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="tags-row">
                    <span className="tag">
                      <strong>{c.scientists_count}</strong>&nbsp;Scientists
                    </span>
                    {c.phd_count > 0 && (
                      <span className="degree-badge degree-PhD">
                        {c.phd_count} PhD
                      </span>
                    )}
                    {c.postdoc_count > 0 && (
                      <span className="degree-badge degree-PostDoc">
                        {c.postdoc_count} PostDoc
                      </span>
                    )}
                    {c.master_count > 0 && (
                      <span className="degree-badge degree-Master">
                        {c.master_count} Master
                      </span>
                    )}
                  </div>

                  <div className="card-footer">
                    <Link
                      href={`/?country=${c.country_code}`}
                      className="inline-link"
                    >
                      Physicists ({c.scientists_count}) →
                    </Link>
                    <Link
                      href={`/vacancies?country=${c.country_code}`}
                      className="inline-link"
                    >
                      Vacancies ({c.open_vacancies_count}) →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </main>
    </>
  );
}

export default function CountriesPage() {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading global country breakdown...</div>
          </div>
        </main>
      }
    >
      <CountriesContent />
    </Suspense>
  );
}
