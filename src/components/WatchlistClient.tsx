"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ACADEMIC_FIELDS,
  FIELD_SUBFIELDS,
  countryCodeToFlag,
} from "@/lib/physics-taxonomy";
import type { SavedAlertRecord } from "@/lib/queries";
import type { Scientist, Vacancy } from "@/lib/types";
import { BookmarkButton } from "./BookmarkButton";

interface WatchlistPayload {
  scientists: Scientist[];
  vacancies: Vacancy[];
  alerts: SavedAlertRecord[];
  bookmarkedIds: string[];
}

interface Props {
  initialData: WatchlistPayload;
  availableCountries: Array<{ value: string; label: string }>;
}

export function WatchlistClient({ initialData, availableCountries }: Props) {
  const [data, setData] = useState<WatchlistPayload>(initialData);
  const [label, setLabel] = useState("");
  const [field, setField] = useState("ALL");
  const [subfield, setSubfield] = useState("ALL");
  const [countryCode, setCountryCode] = useState("ALL");
  const [degreeLevel, setDegreeLevel] = useState("ALL");
  const [saving, setSaving] = useState(false);

  const subfieldOptions =
    field !== "ALL" && FIELD_SUBFIELDS[field] ? FIELD_SUBFIELDS[field] : [];

  async function refreshWatchlist() {
    const res = await fetch("/api/watchlist");
    if (res.ok) {
      setData((await res.json()) as WatchlistPayload);
    }
  }

  async function handleCreateAlert(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "alert",
          label,
          field,
          subfield,
          countryCode,
          degreeLevel,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok && json.data) {
        setData(json.data);
        setLabel("");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAlert(alertId: string) {
    const res = await fetch(
      `/api/watchlist?alertId=${encodeURIComponent(alertId)}`,
      { method: "DELETE" }
    );
    const json = await res.json();
    if (res.ok && json.ok && json.data) {
      setData(json.data);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
      {/* Saved Alert Builder */}
      <section className="panel">
        <h2 className="panel-title">Create Custom Vacancy Alert</h2>
        <p
          style={{
            fontSize: "0.88rem",
            color: "var(--text-secondary)",
            marginBottom: "14px",
          }}
        >
          Save a filter rule across any academic field, country, or degree level.
          Each alert evaluates live openings and exposes a dedicated JSON &amp; RSS
          feed.
        </p>
        <form onSubmit={handleCreateAlert} className="form-grid">
          <div className="form-field">
            <label htmlFor="alert-label" className="form-label">
              Alert Name (optional)
            </label>
            <input
              id="alert-label"
              className="input"
              placeholder="e.g., Germany PhD in Quantum"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="alert-degree" className="form-label">
              Degree Level
            </label>
            <select
              id="alert-degree"
              className="select"
              value={degreeLevel}
              onChange={(e) => setDegreeLevel(e.target.value)}
            >
              <option value="ALL">All Levels</option>
              <option value="PhD">PhD</option>
              <option value="PostDoc">PostDoc</option>
              <option value="Master">Master</option>
              <option value="Faculty">Faculty</option>
              <option value="Research Assistant">Research Assistant</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="alert-field" className="form-label">
              Academic Field
            </label>
            <select
              id="alert-field"
              className="select"
              value={field}
              onChange={(e) => {
                setField(e.target.value);
                setSubfield("ALL");
              }}
            >
              <option value="ALL">All Fields</option>
              {ACADEMIC_FIELDS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="alert-subfield" className="form-label">
              Subfield
            </label>
            <select
              id="alert-subfield"
              className="select"
              value={subfield}
              onChange={(e) => setSubfield(e.target.value)}
              disabled={subfieldOptions.length === 0}
            >
              <option value="ALL">All Subfields</option>
              {subfieldOptions.map((sf) => (
                <option key={sf} value={sf}>
                  {sf}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="alert-country" className="form-label">
              Country
            </label>
            <select
              id="alert-country"
              className="select"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
            >
              <option value="ALL">All Countries</option>
              {availableCountries.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label} ({c.value})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field" style={{ justifyContent: "flex-end" }}>
            <button
              type="submit"
              id="btn-create-alert"
              disabled={saving}
              className="btn btn-primary"
            >
              {saving ? "Saving..." : "+ Save Alert Rule"}
            </button>
          </div>
        </form>
      </section>

      {/* Saved Alerts List */}
      <section>
        <h2 className="panel-title">
          Saved Search Alerts ({data.alerts.length})
        </h2>
        {data.alerts.length === 0 ? (
          <div className="empty-state">
            No saved alerts yet. Create one above to track matching PhD, PostDoc,
            or Master vacancies automatically.
          </div>
        ) : (
          <div className="cards-stack">
            {data.alerts.map((a) => {
              const feedQs = new URLSearchParams({
                field: a.field,
                subfield: a.subfield,
                country: a.country_code,
                degree: a.degree_level,
              }).toString();
              return (
                <article key={a.id} className="vacancy-card">
                  <div className="card-top">
                    <div>
                      <h3 className="vacancy-title">{a.label}</h3>
                      <div className="tags-row" style={{ marginTop: "6px" }}>
                        <span className="tag">{a.field}</span>
                        <span className="tag">{a.degree_level}</span>
                        <span className="tag">{a.country_code}</span>
                        <span className="degree-badge degree-PhD">
                          {a.matching_count} Matching Open
                        </span>
                      </div>
                    </div>
                    <div className="card-links">
                      <a
                        href={`/api/alerts/feed?${feedQs}&format=rss`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        RSS Feed ↗
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteAlert(a.id)}
                        className="btn btn-secondary btn-sm"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {a.matches.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {a.matches.slice(0, 3).map((m) => (
                        <div
                          key={m.id}
                          style={{
                            fontSize: "0.86rem",
                            padding: "8px 10px",
                            background: "var(--bg-canvas)",
                            borderRadius: "var(--radius-sm)",
                            border: "1px solid var(--border-subtle)",
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "12px",
                            flexWrap: "wrap",
                          }}
                        >
                          <span>
                            <strong>[{m.degree_level}]</strong> {m.title} —{" "}
                            {m.institution_name} ({countryCodeToFlag(m.country_code)}{" "}
                            {m.country_code})
                          </span>
                          {m.apply_url && (
                            <a
                              href={m.apply_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-link"
                            >
                              Apply ↗
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bookmarked Scientists */}
      <section>
        <h2 className="panel-title">
          Saved Scientists &amp; Labs ({data.scientists.length})
        </h2>
        {data.scientists.length === 0 ? (
          <div className="empty-state">
            No scientists bookmarked yet. Click <strong>☆ Save</strong> on any
            scientist card or profile to watch their lab page updates.
          </div>
        ) : (
          <div className="cards-grid">
            {data.scientists.map((sci) => (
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
                      {sci.primary_field} · {sci.institution_name}
                    </p>
                  </div>
                  <span className="country-badge">
                    {countryCodeToFlag(sci.country_code)} {sci.country_code}
                  </span>
                </div>
                <div className="card-footer">
                  <BookmarkButton
                    itemType="scientist"
                    itemId={sci.id}
                    initialSaved
                    onToggle={refreshWatchlist}
                  />
                  <Link
                    href={`/scientists/${encodeURIComponent(sci.id)}`}
                    className="btn btn-secondary btn-sm"
                  >
                    Open Profile →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Bookmarked Vacancies */}
      <section>
        <h2 className="panel-title">
          Saved Vacancies ({data.vacancies.length})
        </h2>
        {data.vacancies.length === 0 ? (
          <div className="empty-state">
            No vacancies saved yet. Browse{" "}
            <Link href="/vacancies" className="inline-link">
              PhD &amp; PostDoc Vacancies
            </Link>{" "}
            to bookmark opportunities.
          </div>
        ) : (
          <div className="cards-stack">
            {data.vacancies.map((vac) => (
              <article key={vac.id} className="vacancy-card">
                <div className="card-top">
                  <div>
                    <div className="tags-row">
                      <span
                        className={`degree-badge degree-${vac.degree_level.split(" ")[0]}`}
                      >
                        {vac.degree_level}
                      </span>
                      <span className="tag">{vac.field}</span>
                      <span className="tag">{vac.subfield}</span>
                    </div>
                    <h3 className="vacancy-title" style={{ marginTop: "6px" }}>
                      {vac.title}
                    </h3>
                  </div>
                  <span className="country-badge">
                    {countryCodeToFlag(vac.country_code)} {vac.country}
                  </span>
                </div>
                <div className="card-footer">
                  <BookmarkButton
                    itemType="vacancy"
                    itemId={vac.id}
                    initialSaved
                    onToggle={refreshWatchlist}
                  />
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
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
