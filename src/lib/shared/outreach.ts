/** Cold-email drafts, used by both the Next.js app and the static site. */

export const INQUIRY_TYPES = ["PhD", "PostDoc", "Master", "JRF", "Internship"] as const;
export type InquiryType = (typeof INQUIRY_TYPES)[number];

export interface DraftInput {
  intent: InquiryType;
  professorName: string;
  institution: string | null;
  field: string;
  subfield: string;
  researchSummary: string | null;
  senderName?: string;
  background?: string;
}

/** The first research topic in a profile, or the subfield if there is none. */
export function mainTopic(summary: string | null, subfield: string): string {
  const topics = summary?.match(/\b(?:Research|Focus):\s*([\s\S]+)$/i)?.[1];
  const phrase = topics?.split(/[.;]\s|[.;]$/)[0].trim() ?? "";
  // One item of a comma-separated list, unless it is a fragment ("Atoms").
  const item = phrase.split(/,\s/)[0];
  const first = item.length >= 12 ? item : phrase;
  if (first.length < 4) return subfield;
  if (first.length <= 90) return first;
  return first.slice(0, 90).replace(/[\s,]+\S*$/, "");
}

export function buildOutreachDraft(d: DraftInput): { subject: string; body: string } {
  const topic = mainTopic(d.researchSummary, d.subfield);
  const at = d.institution ? ` at ${d.institution}` : "";
  const subjects: Record<InquiryType, string> = {
    PhD: `Prospective PhD student – ${topic}`,
    PostDoc: `Postdoctoral inquiry – ${topic}`,
    Master: `Master's thesis inquiry – ${topic}`,
    JRF: `JRF / Project Associate inquiry – ${topic}`,
    Internship: `Research internship inquiry – ${topic}`,
  };
  const openings: Record<InquiryType, string> = {
    PhD: `I am writing to ask whether you expect to take on PhD students in your group${at}.`,
    PostDoc: `I am writing to ask about postdoctoral opportunities in your group${at}.`,
    Master: `I am writing to ask whether you supervise Master's thesis students in your group${at}.`,
    JRF: `I am writing to ask about JRF or Project Associate positions in your group${at}.`,
    Internship: `I am writing to ask whether you offer research internships in your group${at}.`,
  };
  const background =
    d.background?.trim() ||
    "[Your degree and university, your main skills, and one project or paper that relates to this work.]";
  const body = `Dear Prof. ${d.professorName},

${openings[d.intent]}

Your work on ${topic} interests me because [name one paper or result of theirs you have read, and what caught your attention].

${background}

I would be glad to send my CV and transcripts. Could you tell me whether you expect openings in the coming cycle, and how best to apply?

Thank you for your time.

Sincerely,
${d.senderName?.trim() || "[Your name]"}`;
  return { subject: subjects[d.intent], body };
}

export function mailtoLink(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;
}
