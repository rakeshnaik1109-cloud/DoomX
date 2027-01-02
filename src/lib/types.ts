export type DegreeLevel =
  | "PhD"
  | "PostDoc"
  | "Master"
  | "Research Assistant"
  | "Faculty";

export interface Institution {
  id: string;
  inspire_id: string | null;
  ror_id: string | null;
  name: string;
  short_name: string | null;
  country: string;
  country_code: string;
  city: string | null;
  website_url: string | null;
  latitude: number | null;
  longitude: number | null;
  papers_count: number;
}

export interface Scientist {
  id: string;
  name: string;
  title: string;
  primary_field: string;
  subfields: string[];
  arxiv_categories: string[];
  institution_id: string | null;
  institution_name: string | null;
  country: string;
  country_code: string;
  city: string | null;
  orcid: string | null;
  inspire_id: string | null;
  openalex_id: string | null;
  email: string | null;
  /** "shared" addresses reach an office or assistant, not the person. */
  email_kind: "direct" | "shared";
  homepage_url: string | null;
  lab_url: string | null;
  research_summary: string | null;
  publications_count: number;
  citations_count: number;
  last_crawled_at: string | null;
  last_webpage_update_at: string | null;
  webpage_status: "active" | "pending" | "unreachable";
  source: string;
  open_vacancies_count?: number;
  open_degree_levels?: DegreeLevel[];
}

export interface Vacancy {
  id: string;
  scientist_id: string | null;
  scientist_name: string | null;
  institution_id: string | null;
  institution_name: string | null;
  title: string;
  degree_level: DegreeLevel;
  field: string;
  subfield: string;
  country: string;
  country_code: string;
  city: string | null;
  region: string | null;
  description: string;
  funding_info: string | null;
  deadline: string | null;
  apply_url: string | null;
  source_url: string | null;
  contact_email: string | null;
  status: "open" | "closed";
  source: string;
  detected_at: string;
  updated_at: string;
  last_seen_at?: string | null;
  closed_at?: string | null;
  closed_reason?: string | null;
}

export interface WebpageUpdate {
  id: string;
  scientist_id: string;
  scientist_name?: string;
  institution_name?: string | null;
  country_code?: string;
  url: string;
  update_type:
    | "vacancy_detected"
    | "vacancy_closed"
    | "news_update"
    | "profile_verified"
    | "publication_sync";
  summary: string;
  detected_at: string;
}

export interface FacetItem {
  value: string;
  label: string;
  count: number;
  code?: string;
}

export interface DirectoryStats {
  total_scientists: number;
  professors_count: number;
  total_institutions: number;
  total_open_vacancies: number;
  total_countries: number;
  phd_vacancies: number;
  postdoc_vacancies: number;
  master_vacancies: number;
  recent_updates_count: number;
  last_sync_at: string | null;
}
