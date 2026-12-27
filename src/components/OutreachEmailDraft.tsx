"use client";

import { useState } from "react";

type InquiryType = "PhD" | "PostDoc" | "Master" | "JRF" | "Internship";

interface Props {
  professorName: string;
  institution: string;
  field: string;
  subfield: string;
  email: string | null;
  researchSummary: string | null;
}

const INTENT_LABELS: Record<InquiryType, string> = {
  PhD: "PhD Inquiry",
  PostDoc: "PostDoc Inquiry",
  Master: "Master's / Thesis",
  JRF: "JRF / Project Position",
  Internship: "Research Internship",
};

function buildDraft(
  intent: InquiryType,
  professorName: string,
  institution: string,
  field: string,
  subfield: string,
  researchSummary: string | null,
  studentName: string,
  studentBg: string
): { subject: string; body: string } {
  const shortTopic = researchSummary
    ? researchSummary
        .replace(/^.*?(?:Research|Focus):\s*/i, "")
        .split(/[.;]/)[0]
        .trim()
        .slice(0, 90)
    : subfield;

  const subjectMap: Record<InquiryType, string> = {
    PhD: `Prospective PhD Student Inquiry – ${shortTopic} (${institution})`,
    PostDoc: `Postdoctoral Research Inquiry – ${shortTopic}`,
    Master: `Master's Thesis / Project Inquiry – ${shortTopic}`,
    JRF: `Application / Inquiry for JRF or Project Associate – ${shortTopic}`,
    Internship: `Research Internship Inquiry – ${shortTopic}`,
  };

  const roleLineMap: Record<InquiryType, string> = {
    PhD: `I am writing to express my strong interest in joining your research group at ${institution} as a PhD student.`,
    PostDoc: `I am writing to inquire about potential postdoctoral opportunities in your research group at ${institution}.`,
    Master: `I am writing to ask whether you are accepting Master's / thesis students in your group at ${institution}.`,
    JRF: `I am writing to inquire about open JRF / Project Associate positions in your research group at ${institution}.`,
    Internship: `I am writing to ask if you have research internship openings in your group at ${institution} for the upcoming term.`,
  };

  const senderName = studentName.trim() || "[Your Name]";
  const bgLine = studentBg.trim()
    ? studentBg.trim()
    : `[Briefly mention your degree, university, relevant coursework/tools, and 1 paper or project related to ${subfield}.]`;

  const body = `Dear Prof. ${professorName},

${roleLineMap[intent]}

I recently reviewed your group's work in ${field}, particularly on ${shortTopic}, and found it closely aligned with my background and research goals.

${bgLine}

I have attached my CV (and relevant publications/transcripts) for your consideration. Would you have a brief opportunity to let me know if openings are available for the upcoming cycle, or the best process to apply?

Thank you very much for your time and consideration.

Sincerely,
${senderName}
[University / Program]
[Phone / Google Scholar / GitHub / Portfolio]`;

  return { subject: subjectMap[intent], body };
}

export function OutreachEmailDraft({
  professorName,
  institution,
  field,
  subfield,
  email,
  researchSummary,
}: Props) {
  const [intent, setIntent] = useState<InquiryType>("PhD");
  const [studentName, setStudentName] = useState("");
  const [studentBg, setStudentBg] = useState("");
  const [copied, setCopied] = useState<"subject" | "body" | null>(null);

  const { subject, body } = buildDraft(
    intent,
    professorName,
    institution,
    field,
    subfield,
    researchSummary,
    studentName,
    studentBg
  );

  const mailtoUrl = email
    ? `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;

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
