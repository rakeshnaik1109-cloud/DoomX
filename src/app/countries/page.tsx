import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { WorldFootprintMap } from "@/components/WorldFootprintMap";
import { ensureSeeded } from "@/lib/ingest/physics";
import {
  ACADEMIC_FIELDS,
  COUNTRY_CENTROIDS,
  countryCodeToFlag,
} from "@/lib/physics-taxonomy";
import { getCountryBreakdown } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Global Footprint by Country — DoomX Academia",
  description:
    "Explore indexed scientists and open PhD, PostDoc, and Master vacancies across countries and academic disciplines.",
};

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function CountriesContent({ searchParams }: PageProps) {
  await connection();
  await ensureSeeded();
  const sp = await searchParams;
  const rawField = sp.field;
  const field = (Array.isArray(rawField) ? rawField[0] : rawField) || "ALL";

  const countries = getCountryBreakdown(field);
  const maxScientists = Math.max(1, ...countries.map((c) => c.scientists_count));

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="hero-top">
            <div>
              <div className="hero-kicker">Global Distribution</div>
              <h1 className="page-title">
                Academic Research Footprint Across {countries.length} Countries
              </h1>
              <p className="page-subtitle">
                Select a discipline or click any country marker on the world map
                to inspect indexed scientists and open PhD, PostDoc, and Master
                vacancies.
              </p>
            </div>
            <Link href="/vacancies" className="btn btn-primary">
              Browse All Open Vacancies →
            </Link>
          </div>

          <div className="chip-grid" style={{ marginTop: "18px" }}>
            <Link
              href="/countries"
              className={`filter-chip${field === "ALL" ? " active" : ""}`}
            >
              All Fields
            </Link>
            {ACADEMIC_FIELDS.map((f) => (
              <Link
                key={f.id}
                href={`/countries?field=${encodeURIComponent(f.id)}`}
                className={`filter-chip${field === f.id ? " active" : ""}`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <main className="main-content">
        <div className="container">
          <WorldFootprintMap countries={countries} />

          <div className="country-grid">
            {countries.map((c) => {
              const region =
                COUNTRY_CENTROIDS[c.country_code]?.region || "Global";
              const pct = Math.max(
                8,
                Math.round((c.scientists_count / maxScientists) * 100)
              );
              const fieldSuffix =
                field !== "ALL" ? `&field=${encodeURIComponent(field)}` : "";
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
                      href={`/?country=${c.country_code}${fieldSuffix}`}
                      className="inline-link"
                    >
                      Scientists ({c.scientists_count}) →
                    </Link>
                    <Link
                      href={`/vacancies?country=${c.country_code}${fieldSuffix}`}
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

export default function CountriesPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="main-content">
          <div className="container">
            <div className="panel">Loading global country footprint...</div>
          </div>
        </main>
      }
    >
      <CountriesContent searchParams={props.searchParams} />
    </Suspense>
  );
}
