import { isPublicHttpUrl } from "./net/safe-fetch";
import { ACADEMIC_FIELDS } from "./physics-taxonomy";
import type { ClaimProfileInput, CommunitySubmissionInput } from "./queries";
import { isIsoDate } from "./shared/dates";
import type { DegreeLevel } from "./types";

export const DEGREE_LEVELS: readonly DegreeLevel[] = [
  "PhD",
  "PostDoc",
  "Master",
  "Research Assistant",
  "Faculty",
];

type Result<T> = { value: T } | { error: string };

function reader(body: Record<string, unknown>) {
  const errors: string[] = [];
  const text = (key: string, label: string, max: number, required = false) => {
    const raw = body[key];
    const value = typeof raw === "string" ? raw.replace(/\p{Cc}+/gu, " ").trim() : "";
    if (!value) {
      if (required) errors.push(`${label} is required.`);
      return undefined;
    }
    if (value.length > max) errors.push(`${label} must be at most ${max} characters.`);
    return value;
  };
  const check = (
    key: string,
    label: string,
    max: number,
    ok: (v: string) => boolean,
    hint: string,
    required = false
  ) => {
    const value = text(key, label, max, required);
    if (value && !ok(value)) errors.push(`${label} ${hint}`);
    return value;
  };
  return {
    errors,
    text,
    url: (key: string, label: string, required = false) =>
      check(key, label, 500, isPublicHttpUrl, "must be a public http:// or https:// address.", required),
    email: (key: string) =>
      check(key, "Email", 200, (v) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v), "is not valid."),
    orcid: (key: string) =>
      check(key, "ORCID iD", 19, (v) => /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(v), "must look like 0000-0002-1825-0097."),
    date: (key: string, label: string) => check(key, label, 10, isIsoDate, "must be a date (YYYY-MM-DD)."),
    oneOf: (key: string, label: string, allowed: readonly string[]) =>
      check(key, label, 80, (v) => allowed.includes(v), "is not one of the choices."),
  };
}

export function parseSubmission(body: Record<string, unknown>): Result<CommunitySubmissionInput> {
  const r = reader(body);
  const countryCode = r.text("countryCode", "Country code", 2, true)?.toUpperCase();
  if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) r.errors.push("Country code must be two letters.");
  const value = {
    scientistName: r.text("scientistName", "Name", 120, true)!,
    title: r.text("title", "Title", 120),
    field: r.oneOf("field", "Field", ACADEMIC_FIELDS.map((f) => f.id)) ?? "Physics",
    institutionName: r.text("institutionName", "Institution", 200, true)!,
    country: r.text("country", "Country", 80, true)!,
    countryCode: countryCode!,
    city: r.text("city", "City", 80),
    subfield: r.text("subfield", "Subfield", 100) ?? "General",
    homepageUrl: r.url("homepageUrl", "Lab webpage", true)!,
    email: r.email("email"),
    orcid: r.orcid("orcid"),
    researchSummary: r.text("researchSummary", "Research summary", 2000),
    vacancyTitle: r.text("vacancyTitle", "Vacancy title", 200),
    vacancyDegree: r.oneOf("vacancyDegree", "Degree level", DEGREE_LEVELS) as DegreeLevel | undefined,
    vacancyDeadline: r.date("vacancyDeadline", "Deadline"),
    vacancyDescription: r.text("vacancyDescription", "Vacancy description", 4000),
    vacancyApplyUrl: r.url("vacancyApplyUrl", "Application link"),
  };
  return r.errors.length ? { error: r.errors.join(" ") } : { value };
}

export function parseClaim(body: Record<string, unknown>): Result<ClaimProfileInput> {
  const r = reader(body);
  const value: ClaimProfileInput = {
    title: r.text("title", "Title", 120),
    labUrl: r.url("labUrl", "Lab webpage"),
    email: r.email("email"),
    orcid: r.orcid("orcid"),
    researchSummary: r.text("researchSummary", "Research summary", 2000),
  };
  if (r.errors.length) return { error: r.errors.join(" ") };
  return Object.values(value).some(Boolean) ? { value } : { error: "Nothing to change." };
}
