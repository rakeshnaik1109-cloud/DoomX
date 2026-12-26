"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  scientistId: string;
  initialTitle: string;
  initialLabUrl: string;
  initialEmail: string;
  initialOrcid: string;
  initialSummary: string;
}

export function ClaimProfileDrawer({
  scientistId,
  initialTitle,
  initialLabUrl,
  initialEmail,
  initialOrcid,
  initialSummary,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [labUrl, setLabUrl] = useState(initialLabUrl);
  const [email, setEmail] = useState(initialEmail);
  const [orcid, setOrcid] = useState(initialOrcid);
  const [researchSummary, setResearchSummary] = useState(initialSummary);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setIsError(false);

    try {
      const res = await fetch(
        `/api/scientists/${encodeURIComponent(scientistId)}/claim`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            labUrl,
            email,
            orcid,
            researchSummary,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setIsError(true);
        setMessage(data.error || "Could not update profile.");
      } else {
        setMessage("Profile claimed and monitoring URL updated!");
        router.refresh();
      }
    } catch {
      setIsError(true);
      setMessage("Network error while updating profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <button
        type="button"
        id="btn-toggle-claim-profile"
        className="btn btn-secondary"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Close Profile Editor" : "✎ Claim / Update Profile"}
      </button>

      {open && (
        <form onSubmit={handleSubmit} className="panel" style={{ padding: "16px" }}>
          <h3
            style={{
              fontFamily: "var(--font-serif), serif",
              fontSize: "1.08rem",
              marginBottom: "10px",
            }}
          >
            Claim &amp; Verify Researcher Metadata
          </h3>

          {message && (
            <div
              className={`alert ${isError ? "alert-error" : "alert-success"}`}
              style={{ marginBottom: "12px", fontSize: "0.82rem" }}
            >
              {message}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div className="form-field">
              <label htmlFor="claim-title" className="form-label">
                Academic Title
              </label>
              <input
                id="claim-title"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="claim-url" className="form-label">
                Monitored Lab / Group URL
              </label>
              <input
                id="claim-url"
                type="url"
                className="input"
                placeholder="https://lab.university.edu/positions"
                value={labUrl}
                onChange={(e) => setLabUrl(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="claim-email" className="form-label">
                Academic Email
              </label>
              <input
                id="claim-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="claim-orcid" className="form-label">
                ORCID iD
              </label>
              <input
                id="claim-orcid"
                className="input"
                value={orcid}
                onChange={(e) => setOrcid(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="claim-summary" className="form-label">
                Research Summary
              </label>
              <textarea
                id="claim-summary"
                className="textarea"
                rows={3}
                value={researchSummary}
                onChange={(e) => setResearchSummary(e.target.value)}
              />
            </div>

            <button
              type="submit"
              id="btn-save-claim"
              disabled={saving}
              className="btn btn-primary btn-sm"
            >
              {saving ? "Saving..." : "Verify & Save Changes"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
