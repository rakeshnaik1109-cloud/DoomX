import type { CountrySummary } from "../src/lib/queries";
import type { DirectoryStats, Scientist, Vacancy, WebpageUpdate } from "../src/lib/types";

/** The shape of data.json, written by scripts/build-pages.ts. */
export type SiteScientist = Pick<
  Scientist,
  | "id" | "name" | "title" | "primary_field" | "subfields" | "institution_name" | "country"
  | "country_code" | "city" | "orcid" | "email" | "email_kind" | "lab_url" | "research_summary"
>;

export type SiteVacancy = Pick<
  Vacancy,
  | "id" | "scientist_id" | "scientist_name" | "institution_name" | "title" | "degree_level" | "field"
  | "subfield" | "country" | "country_code" | "city" | "description" | "funding_info" | "deadline"
  | "apply_url" | "source_url" | "source" | "detected_at"
>;

export type SiteUpdate = Pick<
  WebpageUpdate,
  "scientist_id" | "scientist_name" | "institution_name" | "url" | "update_type" | "summary" | "detected_at"
>;

export interface SiteData {
  generatedAt: string;
  stats: DirectoryStats;
  centroids: Record<string, { lat: number; lng: number; region: string }>;
  countries: CountrySummary[];
  scientists: SiteScientist[];
  vacancies: SiteVacancy[];
  updates: SiteUpdate[];
  feeds: Array<{ slug: string; label: string; region?: string }>;
}
