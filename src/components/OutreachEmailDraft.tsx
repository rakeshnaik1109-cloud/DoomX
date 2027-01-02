"use client";

import { useState } from "react";
import { buildOutreachDraft, mailtoLink, type InquiryType } from "@/lib/shared/outreach";

interface Props {
  professorName: string;
  institution: string | null;
  field: string;
  subfield: string;
  email: string | null;
  /** The address belongs to an office or department, not to the professor. */
  sharedEmail?: boolean;
  researchSummary: string | null;
}

const INTENT_LABELS: Record<InquiryType, string> = {
  PhD: "PhD Inquiry",
  PostDoc: "PostDoc Inquiry",
  Master: "Master's / Thesis",
  JRF: "JRF / Project Position",
  Internship: "Research Internship",
};

export function OutreachEmailDraft({
  professorName,
  institution,
  field,
  subfield,
  email,
  sharedEmail = false,
  researchSummary,
}: Props) {
  const [intent, setIntent] = useState<InquiryType>("PhD");
  const [studentName, setStudentName] = useState("");
  const [studentBg, setStudentBg] = useState("");
  const [copied, setCopied] = useState<"subject" | "body" | null>(null);

  const { subject, body } = buildOutreachDraft({
    intent,
    professorName,
    institution,
    field,
    subfield,
    researchSummary,
    senderName: studentName,
    background: studentBg,
  });

  const mailtoUrl = email ? mailtoLink(email, subject, body) : null;

  async function copyText(kind: "subject" | "body", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // clipboard fallback ignored
    }
  }

  return (
    <section className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
        <h2 className="panel-title" style={{ marginBottom: 0 }}>
          Approach Professor · Cold-Email Draft
        </h2>
        {email ? (
          <span className="mono-meta">To: {email}</span>
        ) : (
          <span className="mono-meta">No email indexed — copy draft for contact form</span>
        )}
      </div>

      {sharedEmail && (
        <p className="alert alert-error" style={{ marginBottom: "12px", fontSize: "0.84rem" }}>
          This address is shared by several people (an office or department). Look for a
          personal address on the lab page first.
        </p>
      )}

      <div className="chip-grid" style={{ marginBottom: "12px" }}>
        {(Object.keys(INTENT_LABELS) as InquiryType[]).map((key) => (
          <button
            key={key}
            type="button"
            className={`filter-chip ${intent === key ? "active" : ""}`}
            onClick={() => setIntent(key)}
          >
            {INTENT_LABELS[key]}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginBottom: "10px" }}>
        <div>
          <label className="filter-label" htmlFor="outreach-name">Your Name</label>
          <input
            id="outreach-name"
            className="input"
            placeholder="e.g., Priya Sharma"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
          />
        </div>
        <div>
          <label className="filter-label" htmlFor="outreach-bg">1-line Background (Optional)</label>
          <input
            id="outreach-bg"
            className="input"
            placeholder="e.g., M.Sc. Physics at IIT ..., working on ..."
            value={studentBg}
            onChange={(e) => setStudentBg(e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginBottom: "10px" }}>
        <div className="filter-label">Subject Line</div>
        <div className="input" style={{ fontSize: "0.86rem", background: "var(--bg-subtle)" }}>
          {subject}
        </div>
      </div>

      <div style={{ marginBottom: "12px" }}>
        <div className="filter-label">Email Draft</div>
        <textarea
          className="input"
          readOnly
          rows={8}
          value={body}
          style={{ fontSize: "0.83rem", lineHeight: 1.5, resize: "vertical", fontFamily: "inherit" }}
        />
      </div>

      <div className="card-links">
        {mailtoUrl && (
          <a href={mailtoUrl} className="btn btn-primary btn-sm">
            ✉ Open in Mail App
          </a>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => copyText("subject", subject)}
        >
          {copied === "subject" ? "✓ Subject Copied" : "Copy Subject"}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => copyText("body", body)}
        >
          {copied === "body" ? "✓ Draft Copied" : "Copy Draft"}
        </button>
      </div>
    </section>
  );
}
