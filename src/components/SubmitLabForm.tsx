"use client";

import Link from "next/link";
import { useState } from "react";
import { ACADEMIC_FIELDS, FIELD_SUBFIELDS } from "@/lib/physics-taxonomy";

const COMMON_COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "DE", name: "Germany" },
  { code: "CH", name: "Switzerland" },
  { code: "FR", name: "France" },
  { code: "IN", name: "India" },
  { code: "JP", name: "Japan" },
  { code: "CN", name: "China" },
  { code: "CA", name: "Canada" },
  { code: "NL", name: "Netherlands" },
  { code: "IT", name: "Italy" },
  { code: "ES", name: "Spain" },
  { code: "SE", name: "Sweden" },
  { code: "AU", name: "Australia" },
  { code: "SG", name: "Singapore" },
  { code: "BR", name: "Brazil" },
  { code: "KR", name: "South Korea" },
  { code: "IL", name: "Israel" },
];

export function SubmitLabForm() {
  const [scientistName, setScientistName] = useState("");
  const [title, setTitle] = useState("Professor");
  const [field, setField] = useState<string>("Physics");
  const [institutionName, setInstitutionName] = useState("");
  const [countryCode, setCountryCode] = useState("CH");
  const [city, setCity] = useState("");
  const [subfield, setSubfield] = useState<string>(FIELD_SUBFIELDS.Physics[0]);
  const [homepageUrl, setHomepageUrl] = useState("");
  const [email, setEmail] = useState("");
  const [orcid, setOrcid] = useState("");
  const [researchSummary, setResearchSummary] = useState("");

  const [includeVacancy, setIncludeVacancy] = useState(true);
  const [vacancyTitle, setVacancyTitle] = useState("");
  const [vacancyDegree, setVacancyDegree] = useState("PhD");
  const [vacancyDeadline, setVacancyDeadline] = useState("");
  const [vacancyDescription, setVacancyDescription] = useState("");
  const [vacancyApplyUrl, setVacancyApplyUrl] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const subfieldOptions = FIELD_SUBFIELDS[field] || FIELD_SUBFIELDS.Physics;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setCreatedId(null);

    const countryObj = COMMON_COUNTRIES.find((c) => c.code === countryCode);

    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scientistName,
          title,
          field,
          institutionName,
          country: countryObj?.name || countryCode,
          countryCode,
          city,
          subfield,
          homepageUrl,
          email,
          orcid,
          researchSummary,
          ...(includeVacancy && vacancyTitle.trim()
            ? {
                vacancyTitle,
                vacancyDegree,
                vacancyDeadline,
                vacancyDescription,
                vacancyApplyUrl,
              }
            : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit profile.");
      } else {
        setCreatedId(data.scientistId);
        setScientistName("");
        setInstitutionName("");
        setHomepageUrl("");
        setVacancyTitle("");
        setVacancyDescription("");
      }
    } catch {
      setError("Network error while submitting form.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="panel" style={{ maxWidth: "820px" }}>
      <h2 className="panel-title">Register a Scientist / Lab Webpage</h2>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: "16px" }}>
          {error}
        </div>
      )}

      {createdId && (
        <div className="alert alert-success" style={{ marginBottom: "16px" }}>
          Profile and monitoring entry saved!{" "}
          <Link
            href={`/scientists/${encodeURIComponent(createdId)}`}
            className="inline-link"
          >
            View created profile →
          </Link>
        </div>
      )}

      <div className="form-grid">
        <div className="form-field">
          <label htmlFor="sub-name" className="form-label">
            Scientist / PI Name *
          </label>
          <input
            id="sub-name"
            className="input"
            required
            placeholder="Dr. Elena Vance"
            value={scientistName}
            onChange={(e) => setScientistName(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="sub-title" className="form-label">
            Academic Title
          </label>
          <input
            id="sub-title"
            className="input"
            placeholder="Professor / Principal Investigator"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="sub-field" className="form-label">
            Academic Field *
          </label>
          <select
            id="sub-field"
            className="select"
            value={field}
            onChange={(e) => {
              const nextField = e.target.value;
              setField(nextField);
              setSubfield((FIELD_SUBFIELDS[nextField] || FIELD_SUBFIELDS.Physics)[0]);
            }}
          >
            {ACADEMIC_FIELDS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="sub-subfield" className="form-label">
            Subfield *
          </label>
          <select
            id="sub-subfield"
            className="select"
            value={subfield}
            onChange={(e) => setSubfield(e.target.value)}
          >
            {subfieldOptions.map((sf) => (
              <option key={sf} value={sf}>
                {sf}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="sub-inst" className="form-label">
            University / Institute *
          </label>
          <input
            id="sub-inst"
            className="input"
            required
            placeholder="ETH Zurich"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="sub-country" className="form-label">
            Country *
          </label>
          <select
            id="sub-country"
            className="select"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
          >
            {COMMON_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label htmlFor="sub-city" className="form-label">
            City
          </label>
          <input
            id="sub-city"
            className="input"
            placeholder="Zurich"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>

        <div className="form-field full">
          <label htmlFor="sub-url" className="form-label">
            Lab or Faculty Webpage URL to Monitor *
          </label>
          <input
            id="sub-url"
            type="url"
            className="input"
            required
            placeholder="https://physics.example.edu/group/openings"
            value={homepageUrl}
            onChange={(e) => setHomepageUrl(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="sub-email" className="form-label">
            Academic Email
          </label>
          <input
            id="sub-email"
            type="email"
            className="input"
            placeholder="pi@university.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="sub-orcid" className="form-label">
            ORCID iD
          </label>
          <input
            id="sub-orcid"
            className="input"
            placeholder="0000-0002-1825-0097"
            value={orcid}
            onChange={(e) => setOrcid(e.target.value)}
          />
        </div>

        <div className="form-field full">
          <label htmlFor="sub-summary" className="form-label">
            Research Focus Summary
          </label>
          <textarea
            id="sub-summary"
            className="textarea"
            rows={2}
            placeholder="Experimental quantum optics, cavity QED, and neutral-atom arrays..."
            value={researchSummary}
            onChange={(e) => setResearchSummary(e.target.value)}
          />
        </div>
      </div>

      <div
        style={{
          marginTop: "22px",
          paddingTop: "18px",
          borderTop: "1px solid var(--border-subtle)",
        }}
      >
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontWeight: 600,
            fontSize: "0.92rem",
            marginBottom: "14px",
            cursor: "pointer",
          }}
        >
          <input
            id="sub-include-vacancy"
            type="checkbox"
            checked={includeVacancy}
            onChange={(e) => setIncludeVacancy(e.target.checked)}
          />
          <span>Also publish an open PhD / PostDoc / Master vacancy</span>
        </label>

        {includeVacancy && (
          <div className="form-grid">
            <div className="form-field full">
              <label htmlFor="sub-vac-title" className="form-label">
                Position Title
              </label>
              <input
                id="sub-vac-title"
                className="input"
                placeholder="PhD Fellowship in Ultracold Quantum Matter"
                value={vacancyTitle}
                onChange={(e) => setVacancyTitle(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="sub-vac-degree" className="form-label">
                Degree / Role Level
              </label>
              <select
                id="sub-vac-degree"
                className="select"
                value={vacancyDegree}
                onChange={(e) => setVacancyDegree(e.target.value)}
              >
                <option value="PhD">PhD</option>
                <option value="PostDoc">PostDoc</option>
                <option value="Master">Master</option>
                <option value="Research Assistant">Research Assistant</option>
                <option value="Faculty">Faculty</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="sub-vac-deadline" className="form-label">
                Application Deadline
              </label>
              <input
                id="sub-vac-deadline"
                type="date"
                className="input"
                value={vacancyDeadline}
                onChange={(e) => setVacancyDeadline(e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label htmlFor="sub-vac-url" className="form-label">
                Application URL
              </label>
              <input
                id="sub-vac-url"
                type="url"
                className="input"
                placeholder="https://physics.example.edu/apply/phd-2027"
                value={vacancyApplyUrl}
                onChange={(e) => setVacancyApplyUrl(e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label htmlFor="sub-vac-desc" className="form-label">
                Position Description &amp; Funding Notes
              </label>
              <textarea
                id="sub-vac-desc"
                className="textarea"
                rows={3}
                placeholder="4-year fully funded PhD position..."
                value={vacancyDescription}
                onChange={(e) => setVacancyDescription(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      <div style={{ marginTop: "20px", display: "flex", gap: "12px" }}>
        <button
          type="submit"
          id="btn-submit-lab"
          disabled={submitting}
          className="btn btn-primary"
        >
          {submitting ? "Saving..." : "Register Lab & Publish"}
        </button>
      </div>
    </form>
  );
}
