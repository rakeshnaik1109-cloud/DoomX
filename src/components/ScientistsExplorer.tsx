"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { countryCodeToFlag, isDirectFacultyOrLabUrl } from "@/lib/physics-taxonomy";
import type { FacetItem, Scientist } from "@/lib/types";
import { BookmarkButton } from "./BookmarkButton";

interface ScientistsResponse {
  scientists: Scientist[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  facets: {
    fields: FacetItem[];
    countries: FacetItem[];
    subfields: FacetItem[];
  };
}

interface Props {
  initialData: ScientistsResponse;
  initialBookmarkedIds: string[];
  initialFilters: {
    q: string;
    field: string;
    role: string;
    country: string;
    subfield: string;
    degree: string;
    hasVacancy: boolean;
    sort: "vacancies" | "updated" | "name";
    page: number;
  };
}

const DEGREE_CHIPS = [
  { value: "ALL", label: "All Scientists" },
  { value: "OPEN_ANY", label: "Hiring Now" },
  { value: "PhD", label: "PhD" },
  { value: "PostDoc", label: "PostDoc" },
  { value: "Master", label: "Master" },
  { value: "Faculty", label: "Faculty" },
];

function formatRelativeDate(iso: string | null): string {
  if (!iso) return "Monitored";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Monitored";
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Updated today";
  if (diffDays === 1) return "Updated 1d ago";
  if (diffDays < 30) return `Updated ${diffDays}d ago`;
  return `Updated ${date.toISOString().slice(0, 10)}`;
}

export function ScientistsExplorer({
  initialData,
  initialBookmarkedIds,
  initialFilters,
}: Props) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState<ScientistsResponse>(initialData);
  const [data, setData] = useState<ScientistsResponse>(initialData);
  const [q, setQ] = useState(initialFilters.q);
  const [field, setField] = useState(initialFilters.field);
  const [role, setRole] = useState(initialFilters.role);
  const [country, setCountry] = useState(initialFilters.country);
  const [subfield, setSubfield] = useState(initialFilters.subfield);
  const [degree, setDegree] = useState(
    initialFilters.hasVacancy && initialFilters.degree === "ALL"
      ? "OPEN_ANY"
      : initialFilters.degree
  );
  const [sort, setSort] = useState<"vacancies" | "updated" | "name">(
    initialFilters.sort
  );
  const [page, setPage] = useState(initialFilters.page);
  const [loading, setLoading] = useState(false);

  const bookmarkedSet = new Set(initialBookmarkedIds);

  if (prevInitial !== initialData) {
    setPrevInitial(initialData);
    setData(initialData);
    setField(initialFilters.field);
    setRole(initialFilters.role);
    setCountry(initialFilters.country);
    setSubfield(initialFilters.subfield);
  }

  async function runQuery(next: {
    q?: string;
    field?: string;
    role?: string;
    country?: string;
    subfield?: string;
    degree?: string;
    sort?: "vacancies" | "updated" | "name";
    page?: number;
  }) {
    const nextQ = next.q !== undefined ? next.q : q;
    const nextField = next.field !== undefined ? next.field : field;
    const nextRole = next.role !== undefined ? next.role : role;
    const nextCountry = next.country !== undefined ? next.country : country;
    const nextSubfield = next.subfield !== undefined ? next.subfield : subfield;
    const nextDegree = next.degree !== undefined ? next.degree : degree;
    const nextSort = next.sort !== undefined ? next.sort : sort;
    const nextPage = next.page !== undefined ? next.page : 1;

    setQ(nextQ);
    setField(nextField);
    setRole(nextRole);
    setCountry(nextCountry);
    setSubfield(nextSubfield);
    setDegree(nextDegree);
    setSort(nextSort);
    setPage(nextPage);
    setLoading(true);

    const sp = new URLSearchParams();
    if (nextQ.trim()) sp.set("q", nextQ.trim());
    if (nextField !== "ALL") sp.set("field", nextField);
    if (nextRole !== "ALL") sp.set("role", nextRole);
    if (nextCountry !== "ALL") sp.set("country", nextCountry);
    if (nextSubfield !== "ALL") sp.set("subfield", nextSubfield);
    if (nextDegree === "OPEN_ANY") {
      sp.set("hasVacancy", "true");
    } else if (nextDegree !== "ALL") {
      sp.set("degree", nextDegree);
    }
    if (nextSort !== "vacancies") sp.set("sort", nextSort);
    if (nextPage > 1) sp.set("page", String(nextPage));

    const qs = sp.toString();
    router.replace(qs ? `/?${qs}` : "/", { scroll: false });

    try {
      const res = await fetch(`/api/scientists?${qs}`);
      if (res.ok) {
        const json = (await res.json()) as ScientistsResponse;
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
      role: "ALL",
      country: "ALL",
      subfield: "ALL",
      degree: "ALL",
      sort: "vacancies",
      page: 1,
    });
  }

  const hasActiveFilters =
    q.trim() !== "" ||
    field !== "ALL" ||
    role !== "ALL" ||
    country !== "ALL" ||
    subfield !== "ALL" ||
    degree !== "ALL";

  return (
    <div className="explorer-layout">
      <aside className="filter-rail" aria-label="Scientist filters">
        <div className="filter-header">
          <h2 className="filter-heading">Filter Directory</h2>
          {hasActiveFilters && (
            <button
              type="button"
              id="btn-reset-scientist-filters"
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
          <label htmlFor="scientist-search-input" className="filter-label">
            Search Scientists or Labs
          </label>
          <div style={{ display: "flex", gap: "6px" }}>
            <input
              id="scientist-search-input"
              type="search"
              className="input"
              placeholder="Name, CERN, CRISPR, ML..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button type="submit" id="btn-scientist-search" className="btn btn-primary btn-sm">
              Go
            </button>
          </div>
        </form>

        <div className="filter-group">
          <span className="filter-label">Academic Field</span>
          <div className="facet-scroll" style={{ maxHeight: "180px" }}>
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
                id={`facet-field-${item.value.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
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
          <span className="filter-label">Academic Role</span>
          <div className="chip-grid">
            <button
              type="button"
              id="chip-role-all"
              className={`filter-chip${role === "ALL" ? " active" : ""}`}
              onClick={() => runQuery({ role: "ALL", page: 1 })}
            >
              All Roles
            </button>
            <button
              type="button"
              id="chip-role-professor"
              className={`filter-chip${role === "professor" ? " active" : ""}`}
              onClick={() => runQuery({ role: "professor", page: 1 })}
            >
              Professors &amp; Faculty
            </button>
          </div>
        </div>

        <div className="filter-group">
          <span className="filter-label">Open Vacancies</span>
          <div className="chip-grid">
            {DEGREE_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                id={`chip-degree-${chip.value.toLowerCase()}`}
                className={`filter-chip${degree === chip.value ? " active" : ""}`}
                onClick={() => runQuery({ degree: chip.value, page: 1 })}
              >
                {chip.label}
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
          <span className="filter-label">Country / Region</span>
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

      <section aria-label="Scientist results">
        <div className="results-toolbar">
          <div className="results-meta">
            Showing <strong>{data.scientists.length}</strong> of{" "}
            <strong>{data.total}</strong> indexed scientists
            {role === "professor" ? " (Professors & Faculty)" : ""}
            {field !== "ALL" ? ` in ${field}` : ""}
            {loading ? " · Updating..." : ""}
          </div>

          <div className="toolbar-controls">
            <button
              type="button"
              id="btn-export-scientists-csv"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const header = [
                  "Name",
                  "Title",
                  "Field",
                  "Subfields",
                  "Institution",
                  "City",
                  "Country",
                  "Email",
                  "Lab/Faculty URL",
                  "Open Vacancies",
                ];
                const escCell = (v: unknown) =>
                  `"${String(v ?? "").replace(/"/g, '""')}"`;
                const rows = data.scientists.map((s) =>
                  [
                    s.name,
                    s.title,
                    s.primary_field,
                    s.subfields.join("; "),
                    s.institution_name || "",
                    s.city || "",
                    s.country,
                    s.email || "",
                    s.lab_url || s.homepage_url || "",
                    s.open_vacancies_count || 0,
                  ]
                    .map(escCell)
                    .join(",")
                );
                const blob = new Blob([[header.join(","), ...rows].join("\n")], {
                  type: "text/csv;charset=utf-8",
                });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = "doomx-scientists-export.csv";
                a.click();
                URL.revokeObjectURL(a.href);
              }}
            >
              ⬇ Export CSV
            </button>
            <label htmlFor="scientist-sort-select" className="filter-label">
              Sort
            </label>
            <select
              id="scientist-sort-select"
              className="select"
              style={{ width: "auto" }}
              value={sort}
              onChange={(e) =>
                runQuery({
                  sort: e.target.value as "vacancies" | "updated" | "name",
                  page: 1,
                })
              }
            >
              <option value="vacancies">Most Open Vacancies</option>
              <option value="updated">Recently Updated Webpage</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>

        {data.scientists.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontWeight: 600, marginBottom: "8px" }}>
              No scientists matched the selected filters.
            </p>
            <p style={{ fontSize: "0.88rem", marginBottom: "16px" }}>
              Try clearing a country or subfield filter, or register a new research lab webpage.
            </p>
            <button type="button" className="btn btn-secondary" onClick={resetAll}>
              Clear all filters
            </button>
          </div>
        ) : (
          <div className="cards-grid">
            {data.scientists.map((sci) => {
              const candidateUrl = sci.lab_url || sci.homepage_url;
              const webpageUrl = isDirectFacultyOrLabUrl(candidateUrl)
                ? candidateUrl
                : null;
              return (
                <article key={sci.id} className="card">
                  <div className="card-top">
                    <div>
                      <Link
                        href={`/scientists/${encodeURIComponent(sci.id)}`}
                        className="scientist-name"
                      >
                        {sci.name}
                      </Link>
                      <p className="scientist-role">
                        {sci.title} · {sci.institution_name || "Independent / Global"}
                        {sci.city ? `, ${sci.city}` : ""}
                      </p>
                    </div>
                    <span className="country-badge" title={sci.country}>
                      <span>{countryCodeToFlag(sci.country_code)}</span>
                      <span>{sci.country_code}</span>
                    </span>
                  </div>

                  <div className="tags-row">
                    <span
                      className="tag"
                      style={{
                        background: "var(--accent-soft)",
                        color: "var(--accent)",
                        borderColor: "var(--accent-border)",
                        fontWeight: 600,
                      }}
                    >
                      {sci.primary_field}
                    </span>
                    {sci.subfields.slice(0, 2).map((sf) => (
                      <span key={sf} className="tag">
                        {sf}
                      </span>
                    ))}
                    {sci.open_degree_levels &&
                      sci.open_degree_levels.map((lvl) => (
                        <span
                          key={lvl}
                          className={`degree-badge degree-${lvl.split(" ")[0]}`}
                        >
                          Open {lvl}
                        </span>
                      ))}
                  </div>

                  <p className="card-summary">
                    {sci.research_summary ||
                      `Research group at ${sci.institution_name || sci.country} working on ${sci.subfields.join(", ")}.`}
                  </p>

                  <div className="card-footer">
                    <div className="card-links">
                      {webpageUrl ? (
                        <a
                          href={webpageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-link"
                          title={webpageUrl}
                        >
                          Lab / Faculty Page ↗
                        </a>
                      ) : (
                        <span className="monitor-status">
                          <span className="status-dot" />
                          <span>{formatRelativeDate(sci.last_webpage_update_at)}</span>
                        </span>
                      )}
                      {sci.email && (
                        <a
                          href={`mailto:${sci.email}`}
                          className="inline-link"
                          title={
                            sci.email_kind === "shared"
                              ? `${sci.email} (shared office address)`
                              : sci.email
                          }
                        >
                          ✉ Email
                        </a>
                      )}
                    </div>

                    <div className="card-links">
                      <BookmarkButton
                        itemType="scientist"
                        itemId={sci.id}
                        initialSaved={bookmarkedSet.has(`scientist:${sci.id}`)}
                      />
                      <Link
                        href={`/scientists/${encodeURIComponent(sci.id)}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Profile
                        {sci.open_vacancies_count
                          ? ` (${sci.open_vacancies_count})`
                          : ""}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {data.totalPages > 1 && (
          <div className="pagination">
            <button
              type="button"
              id="btn-sci-prev"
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
              id="btn-sci-next"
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
