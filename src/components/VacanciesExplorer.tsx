"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { countryCodeToFlag } from "@/lib/physics-taxonomy";
import type { FacetItem, Vacancy } from "@/lib/types";
import { BookmarkButton } from "./BookmarkButton";

interface VacanciesResponse {
  vacancies: Vacancy[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  facets: {
    fields: FacetItem[];
    degrees: FacetItem[];
    countries: FacetItem[];
    subfields: FacetItem[];
  };
}

interface Props {
  initialData: VacanciesResponse;
  initialBookmarkedIds: string[];
  initialFilters: {
    q: string;
    field: string;
    degree: string;
    country: string;
    subfield: string;
    sort: "recent" | "deadline";
    page: number;
  };
}

const DEGREE_TABS = ["ALL", "PhD", "PostDoc", "Master", "Faculty", "Research Assistant"];

export function VacanciesExplorer({
  initialData,
  initialBookmarkedIds,
  initialFilters,
}: Props) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState<VacanciesResponse>(initialData);
  const [data, setData] = useState<VacanciesResponse>(initialData);
  const [q, setQ] = useState(initialFilters.q);
  const [field, setField] = useState(initialFilters.field);
  const [degree, setDegree] = useState(initialFilters.degree);
  const [country, setCountry] = useState(initialFilters.country);
  const [subfield, setSubfield] = useState(initialFilters.subfield);
  const [sort, setSort] = useState<"recent" | "deadline">(initialFilters.sort);
  const [page, setPage] = useState(initialFilters.page);
  const [loading, setLoading] = useState(false);

  const bookmarkedSet = new Set(initialBookmarkedIds);

  if (prevInitial !== initialData) {
    setPrevInitial(initialData);
    setData(initialData);
    setField(initialFilters.field);
    setCountry(initialFilters.country);
    setSubfield(initialFilters.subfield);
  }

  async function runQuery(next: {
    q?: string;
    field?: string;
    degree?: string;
    country?: string;
    subfield?: string;
    sort?: "recent" | "deadline";
    page?: number;
  }) {
    const nextQ = next.q !== undefined ? next.q : q;
    const nextField = next.field !== undefined ? next.field : field;
    const nextDegree = next.degree !== undefined ? next.degree : degree;
    const nextCountry = next.country !== undefined ? next.country : country;
    const nextSubfield = next.subfield !== undefined ? next.subfield : subfield;
    const nextSort = next.sort !== undefined ? next.sort : sort;
    const nextPage = next.page !== undefined ? next.page : 1;

    setQ(nextQ);
    setField(nextField);
    setDegree(nextDegree);
    setCountry(nextCountry);
    setSubfield(nextSubfield);
    setSort(nextSort);
    setPage(nextPage);
    setLoading(true);

    const sp = new URLSearchParams();
    if (nextQ.trim()) sp.set("q", nextQ.trim());
    if (nextField !== "ALL") sp.set("field", nextField);
    if (nextDegree !== "ALL") sp.set("degree", nextDegree);
    if (nextCountry !== "ALL") sp.set("country", nextCountry);
    if (nextSubfield !== "ALL") sp.set("subfield", nextSubfield);
    if (nextSort !== "recent") sp.set("sort", nextSort);
    if (nextPage > 1) sp.set("page", String(nextPage));

    const qs = sp.toString();
    router.replace(qs ? `/vacancies?${qs}` : "/vacancies", { scroll: false });

    try {
      const res = await fetch(`/api/vacancies?${qs}`);
      if (res.ok) {
        const json = (await res.json()) as VacanciesResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }

  function resetAll() {
    runQuery({
      q: "",
      field: "ALL",
      degree: "ALL",
      country: "ALL",
      subfield: "ALL",
      sort: "recent",
      page: 1,
    });
  }

  const hasFilters =
    q.trim() !== "" ||
    field !== "ALL" ||
    degree !== "ALL" ||
    country !== "ALL" ||
    subfield !== "ALL";

  return (
    <div className="explorer-layout">
      <aside className="filter-rail" aria-label="Vacancy filters">
        <div className="filter-header">
          <h2 className="filter-heading">Filter Vacancies</h2>
          {hasFilters && (
            <button
              type="button"
              id="btn-reset-vacancy-filters"
              className="text-link-btn"
              onClick={resetAll}
            >
              Reset all
            </button>
          )}
        </div>

        <form
          className="filter-group"
          onSubmit={(e) => {
            e.preventDefault();
            runQuery({ q, page: 1 });
          }}
        >
          <label htmlFor="vacancy-search-input" className="filter-label">
            Search Position or Supervisor
          </label>
          <div style={{ display: "flex", gap: "6px" }}>
            <input
              id="vacancy-search-input"
              type="search"
              className="input"
              placeholder="Neutrino, ML, ETH..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button type="submit" id="btn-vacancy-search" className="btn btn-primary btn-sm">
              Go
            </button>
          </div>
        </form>

        <div className="filter-group">
          <span className="filter-label">Academic Field</span>
          <div className="facet-scroll" style={{ maxHeight: "150px" }}>
            <button
              type="button"
              className={`facet-item${field === "ALL" ? " active" : ""}`}
              onClick={() => runQuery({ field: "ALL", subfield: "ALL", page: 1 })}
            >
              <span className="facet-name">All Fields</span>
              <span className="facet-count">{data.facets.fields.length}</span>
            </button>
            {data.facets.fields.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`facet-item${field === item.value ? " active" : ""}`}
                onClick={() => runQuery({ field: item.value, subfield: "ALL", page: 1 })}
              >
                <span className="facet-name">{item.label}</span>
                <span className="facet-count">{item.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="filter-label">Degree / Role Level</span>
          <div className="chip-grid">
            {DEGREE_TABS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                id={`vac-chip-${lvl.toLowerCase().replace(/\s+/g, "-")}`}
                className={`filter-chip${degree === lvl ? " active" : ""}`}
                onClick={() => runQuery({ degree: lvl, page: 1 })}
              >
                {lvl === "ALL" ? "All Levels" : lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="filter-label">Subfield</span>
          <div className="facet-scroll">
            <button
              type="button"
              className={`facet-item${subfield === "ALL" ? " active" : ""}`}
              onClick={() => runQuery({ subfield: "ALL", page: 1 })}
            >
              <span className="facet-name">All Subfields</span>
              <span className="facet-count">{data.total}</span>
            </button>
            {data.facets.subfields.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`facet-item${subfield === item.value ? " active" : ""}`}
                onClick={() => runQuery({ subfield: item.value, page: 1 })}
              >
                <span className="facet-name">{item.label}</span>
                <span className="facet-count">{item.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <span className="filter-label">Country</span>
          <div className="facet-scroll">
            <button
              type="button"
              className={`facet-item${country === "ALL" ? " active" : ""}`}
              onClick={() => runQuery({ country: "ALL", page: 1 })}
            >
              <span className="facet-name">🌐 All Countries</span>
              <span className="facet-count">{data.facets.countries.length}</span>
            </button>
            {data.facets.countries.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`facet-item${country === item.value ? " active" : ""}`}
                onClick={() => runQuery({ country: item.value, page: 1 })}
              >
                <span className="facet-name">
                  {countryCodeToFlag(item.value)} {item.label}
                </span>
                <span className="facet-count">{item.count}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <section aria-label="Vacancy listings">
        <div className="results-toolbar">
          <div className="results-meta">
            Showing <strong>{data.vacancies.length}</strong> of{" "}
            <strong>{data.total}</strong> open academic vacancies
            {field !== "ALL" ? ` in ${field}` : ""}
            {loading ? " · Updating..." : ""}
          </div>

          <div className="toolbar-controls">
            <label htmlFor="vacancy-sort-select" className="filter-label">
              Sort
            </label>
            <select
              id="vacancy-sort-select"
              className="select"
              style={{ width: "auto" }}
              value={sort}
              onChange={(e) =>
                runQuery({
                  sort: e.target.value as "recent" | "deadline",
                  page: 1,
                })
              }
            >
              <option value="recent">Most Recently Detected</option>
              <option value="deadline">Earliest Deadline</option>
            </select>
          </div>
        </div>

        {data.vacancies.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontWeight: 600, marginBottom: "8px" }}>
              No open vacancies matched your filter selection.
            </p>
            <button type="button" className="btn btn-secondary" onClick={resetAll}>
              Show all open vacancies
            </button>
          </div>
        ) : (
          <div className="cards-stack">
            {data.vacancies.map((vac) => (
              <article key={vac.id} className="vacancy-card">
                <div className="card-top">
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div className="tags-row">
                      <span
                        className={`degree-badge degree-${vac.degree_level.split(" ")[0]}`}
                      >
                        {vac.degree_level}
                      </span>
                      <span
                        className="tag"
                        style={{
                          background: "var(--accent-soft)",
                          color: "var(--accent)",
                          borderColor: "var(--accent-border)",
                          fontWeight: 600,
                        }}
                      >
                        {vac.field}
                      </span>
                      <span className="tag">{vac.subfield}</span>
                      {vac.funding_info && (
                        <span
                          className="tag"
                          style={{
                            background: "var(--success-bg)",
                            color: "var(--success-fg)",
                            borderColor: "#b7e2cb",
                          }}
                        >
                          Funded / Fellowship
                        </span>
                      )}
                    </div>
                    <h3 className="vacancy-title">{vac.title}</h3>
                  </div>

                  <span className="country-badge">
                    <span>{countryCodeToFlag(vac.country_code)}</span>
                    <span>{vac.country}</span>
                  </span>
                </div>

                <div className="vacancy-meta-row">
                  <span>
                    <strong>Institution:</strong>{" "}
                    {vac.institution_name || "Research Institute"}
                    {vac.city ? ` (${vac.city})` : ""}
                  </span>
                  {vac.scientist_name && vac.scientist_id && (
                    <span>
                      <strong>Supervisor / Contact:</strong>{" "}
                      <Link
                        href={`/scientists/${encodeURIComponent(vac.scientist_id)}`}
                        className="inline-link"
                      >
                        {vac.scientist_name}
                      </Link>
                    </span>
                  )}
                  {vac.deadline && (
                    <span className="mono-meta">Deadline: {vac.deadline}</span>
                  )}
                </div>

                <p className="card-summary">{vac.description}</p>

                <div className="card-footer">
                  <span className="mono-meta">
                    Source: {vac.source} · Updated {vac.updated_at.slice(0, 10)}
                  </span>
                  <div className="card-links">
                    <BookmarkButton
                      itemType="vacancy"
                      itemId={vac.id}
                      initialSaved={bookmarkedSet.has(`vacancy:${vac.id}`)}
                    />
                    {vac.scientist_id && (
                      <Link
                        href={`/scientists/${encodeURIComponent(vac.scientist_id)}`}
                        className="btn btn-secondary btn-sm"
                      >
                        View Scientist Profile
                      </Link>
                    )}
                    {vac.apply_url && (
                      <a
                        href={vac.apply_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                      >
                        Apply / Announcement ↗
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {data.totalPages > 1 && (
          <div className="pagination">
            <button
              type="button"
              id="btn-vac-prev"
              className="btn btn-secondary btn-sm"
              disabled={page <= 1 || loading}
              onClick={() => runQuery({ page: page - 1 })}
            >
              ← Previous
            </button>
            <span className="mono-meta">
              Page {page} of {data.totalPages}
            </span>
            <button
              type="button"
              id="btn-vac-next"
              className="btn btn-secondary btn-sm"
              disabled={page >= data.totalPages || loading}
              onClick={() => runQuery({ page: page + 1 })}
            >
              Next →
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
