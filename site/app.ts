import { buildDeadlineCalendar } from "../src/lib/shared/calendar";
import { toCsv } from "../src/lib/shared/csv";
import { daysUntil, isExpired } from "../src/lib/shared/dates";
import { createMatcher, type Match } from "../src/lib/shared/matching";
import {
  INQUIRY_TYPES,
  buildOutreachDraft,
  mailtoLink,
  type InquiryType,
} from "../src/lib/shared/outreach";
import { LANGUAGES, pickLanguage, translate, type Lang } from "./i18n";
import type { SiteData, SiteScientist, SiteUpdate, SiteVacancy } from "./types";

// ---------- storage ----------

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows may refuse storage; the page still works without it.
  }
}

// ---------- state ----------

const TABS = ["scientists", "vacancies", "countries", "updates", "saved"] as const;
type Tab = (typeof TABS)[number];

const FILTER_DEFAULTS = {
  q: "", field: "", subfield: "", level: "", region: "", country: "", inst: "",
  hiring: "", funded: "", email: "", sort: "",
};
type Filters = typeof FILTER_DEFAULTS;
type FilterKey = keyof Filters;

interface SavedSearch {
  tab: "scientists" | "vacancies";
  query: string;
  /** Openings found after this moment count as new. */
  seenAt: string;
}

interface Progress {
  status: string;
  at: string;
}

const PAGE_SIZE = 40;
const PROGRESS = ["None", "Saved", "Drafted", "Emailed", "Replied", "Interview"];

let data: SiteData;
let tab: Tab = "scientists";
let filters: Filters = { ...FILTER_DEFAULTS };
let visible = PAGE_SIZE;
let openId: string | null = null;
let intent: InquiryType = "PhD";

// Language pages such as /es/ sit one folder below the shared files.
const ROOT = document.querySelector<HTMLScriptElement>("script[src]")!.getAttribute("src")!.replace("app.js", "");
const query = new URLSearchParams(location.search);
let lang: Lang = pickLanguage([
  query.get("lang") ?? "",
  load<string>("doomx_lang", ""),
  // The English page is the front door, so there the browser decides.
  ...(document.documentElement.lang === "en" ? (navigator.languages ?? []) : [document.documentElement.lang]),
]);
let interests = load<string>("doomx_interests", "");
const sender = load("doomx_sender", { name: "", background: "" });
const bookmarks = new Set(load<string[]>("doomx_bookmarks", []));
const savedTitles = load<Record<string, string>>("doomx_saved_titles", {});
let searches = load<SavedSearch[]>("doomx_searches", []);
// Earlier versions stored only the status text.
const progress: Record<string, Progress> = Object.fromEntries(
  Object.entries(load<Record<string, string | Progress>>("doomx_outreach", {})).map(([id, v]) => [
    id,
    typeof v === "string" ? { status: v, at: "" } : v,
  ])
);

const previousVisit = load<string>("doomx_last_visit", "");
const peopleById = new Map<string, SiteScientist>();
const openingsByPerson = new Map<string, SiteVacancy[]>();
const haystacks = new Map<string, string>();
let matchPeople: (text: string) => Map<string, Match>;
let matchOpenings: (text: string) => Map<string, Match>;

// ---------- small helpers ----------

const t = (key: string, n?: number | string) => translate(lang, key, n);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

function esc(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );
}

/** Links come from other websites: allow web addresses only. */
const safeUrl = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);

const external = (url: string | null | undefined, label: string, cls = "inline-link") =>
  safeUrl(url)
    ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span aria-hidden="true"> ↗</span></a>`
    : "";

function flag(code: string): string {
  return /^[A-Z]{2}$/.test(code) && code !== "UN"
    ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)))
    : "🌐";
}

let regionNames: Intl.DisplayNames | null = null;
function countryName(code: string, fallback = code): string {
  try {
    regionNames ??= new Intl.DisplayNames([lang], { type: "region" });
    return (code !== "UN" && regionNames.of(code)) || fallback;
  } catch {
    return fallback;
  }
}

const number = (n: number) => new Intl.NumberFormat(lang).format(n);

function date(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(d);
}

const isNew = (v: SiteVacancy) => previousVisit !== "" && v.detected_at > previousVisit;
const regionOf = (code: string) => data.centroids[code]?.region ?? "";
const isProfile = (url: string | null) => safeUrl(url) && !/^https?:\/\/(www\.)?orcid\.org\//i.test(url!);

function toast(message: string) {
  const el = $("toast")!;
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2200);
}

function download(name: string, type: string, content: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- address bar: every view is a shareable link ----------

function filterQuery(f: Filters): string {
  const sp = new URLSearchParams();
  for (const key of Object.keys(FILTER_DEFAULTS) as FilterKey[]) if (f[key]) sp.set(key, f[key]);
  return sp.toString();
}

function parseFilters(text: string): Filters {
  const sp = new URLSearchParams(text);
  const f = { ...FILTER_DEFAULTS };
  for (const key of Object.keys(f) as FilterKey[]) f[key] = sp.get(key) ?? "";
  return f;
}

function currentHash(): string {
  const sp = new URLSearchParams(filterQuery(filters));
  if (openId) sp.set("profile", openId);
  const qs = sp.toString();
  return `#${tab}${qs ? `?${qs}` : ""}`;
}

function readHash() {
  const [name, qs = ""] = location.hash.slice(1).split("?");
  tab = TABS.find((x) => x === name) ?? "scientists";
  filters = parseFilters(qs);
  openId = new URLSearchParams(qs).get("profile");
  visible = PAGE_SIZE;
}

function syncHash(push: boolean) {
  const hash = currentHash();
  if (hash === location.hash) return;
  history[push ? "pushState" : "replaceState"](null, "", hash);
}

// ---------- filtering ----------

const words = (text: string) => fold(text).split(/\s+/).filter(Boolean);

/** Lower case without accents, so "Muller" finds "Müller". */
function fold(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

function hay(id: string, build: () => string): string {
  let value = haystacks.get(id);
  if (value === undefined) haystacks.set(id, (value = fold(build())));
  return value;
}

function filterPeople(f: Filters): SiteScientist[] {
  const terms = words(f.q);
  const list = data.scientists.filter((s) => {
    const open = openingsByPerson.get(s.id) ?? [];
    return (
      (!f.field || s.primary_field === f.field) &&
      (!f.subfield || s.subfields.includes(f.subfield)) &&
      (!f.country || s.country_code === f.country) &&
      (!f.region || regionOf(s.country_code) === f.region) &&
      (!f.inst || s.institution_name === f.inst) &&
      (!f.hiring || open.length > 0) &&
      (!f.email || (s.email && s.email_kind !== "shared")) &&
      (!f.level || open.some((v) => v.degree_level === f.level)) &&
      (terms.length === 0 ||
        ((h) => terms.every((w) => h.includes(w)))(
          hay(s.id, () =>
            [s.name, s.title, s.institution_name, s.city, s.country, s.primary_field, ...s.subfields, s.research_summary].join(" ")
          )
        ))
    );
  });
  const scores = interests ? matchPeople(interests) : null;
  const sort = f.sort || (scores ? "match" : "openings");
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "match" && scores) {
    list.sort((a, b) => (scores.get(b.id)?.score ?? 0) - (scores.get(a.id)?.score ?? 0));
  } else {
    const n = (s: SiteScientist) => openingsByPerson.get(s.id)?.length ?? 0;
    list.sort((a, b) => n(b) - n(a));
  }
  return list;
}

function filterOpenings(f: Filters): SiteVacancy[] {
  const terms = words(f.q);
  const list = data.vacancies.filter(
    (v) =>
      (!f.field || v.field === f.field) &&
      (!f.subfield || v.subfield === f.subfield) &&
      (!f.country || v.country_code === f.country) &&
      (!f.region || regionOf(v.country_code) === f.region) &&
      (!f.level || v.degree_level === f.level) &&
      (!f.funded || v.funding_info) &&
      (terms.length === 0 ||
        ((h) => terms.every((w) => h.includes(w)))(
          hay(v.id, () =>
            [v.title, v.description, v.institution_name, v.scientist_name, v.city, v.country, v.field, v.subfield].join(" ")
          )
        ))
  );
  const scores = interests ? matchOpenings(interests) : null;
  const sort = f.sort || (scores ? "match" : "recent");
  const newest = (a: SiteVacancy, b: SiteVacancy) => b.detected_at.localeCompare(a.detected_at);
  if (sort === "deadline") {
    list.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || newest(a, b));
  } else if (sort === "match" && scores) {
    list.sort((a, b) => (scores.get(b.id)?.score ?? 0) - (scores.get(a.id)?.score ?? 0) || newest(a, b));
  } else list.sort(newest);
  return list;
}

// ---------- pieces ----------

function saveButton(type: "scientist" | "vacancy", id: string): string {
  const on = bookmarks.has(`${type}:${id}`);
  return `<button type="button" class="btn btn-sm ${on ? "btn-primary" : "btn-secondary"}" data-action="save" data-type="${type}" data-id="${esc(id)}" aria-pressed="${on}">${on ? "★" : "☆"} ${esc(t(on ? "saved" : "save"))}</button>`;
}

function emailLink(s: SiteScientist): string {
  if (!s.email) return "";
  const office = s.email_kind === "shared";
  return `<a class="inline-link" href="${esc(mailtoLink(s.email, "", "").split("?")[0])}"${office ? ` title="${esc(t("office_note"))}"` : ""}>✉ ${esc(t(office ? "office_email" : "email"))}</a>`;
}

const level = (name: string) =>
  `<span class="degree-badge degree-${esc(name.split(" ")[0])}">${esc(t(name))}</span>`;

const matchBadge = (m?: Match) =>
  m ? `<span class="tag tag-match" title="${esc(m.terms.join(", "))}">${m.score}% ${esc(t("match"))}</span>` : "";

function deadlineBadge(v: SiteVacancy): string {
  const days = daysUntil(v.deadline);
  if (days === null || days < 0) return "";
  const text =
    days === 0
      ? t("last_day")
      : new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(days, "day");
  return `<span class="tag ${days <= 14 ? "tag-urgent" : ""}">${esc(t("sort_deadline"))}: ${esc(date(v.deadline!.slice(0, 10)))} · ${esc(text)}</span>`;
}

function personCard(s: SiteScientist, m?: Match): string {
  const open = openingsByPerson.get(s.id) ?? [];
  const p = progress[s.id];
  return `
  <article class="card">
    <div class="card-top">
      <div>
        <h3 class="card-heading"><button type="button" class="scientist-name link-reset" data-action="profile" data-id="${esc(s.id)}">${esc(s.name)}</button></h3>
        <p class="scientist-role">${esc([s.title, s.institution_name, s.city].filter(Boolean).join(" · "))}</p>
      </div>
      <span class="country-badge" title="${esc(countryName(s.country_code, s.country))}">${flag(s.country_code)} ${esc(s.country_code)}</span>
    </div>
    <div class="tags-row">
      ${matchBadge(m)}
      <span class="tag tag-field">${esc(t(s.primary_field))}</span>
      ${s.subfields.slice(0, 2).map((x) => `<span class="tag">${esc(x)}</span>`).join("")}
      ${[...new Set(open.map((v) => v.degree_level))].map(level).join("")}
      ${p && p.status !== "None" ? `<span class="tag">● ${esc(t(`st_${p.status}`))}</span>` : ""}
    </div>
    <p class="card-summary" dir="auto">${esc(s.research_summary)}</p>
    <div class="card-footer">
      <div class="card-links">${isProfile(s.lab_url) ? external(s.lab_url, t("lab_page")) : ""}${emailLink(s)}</div>
      <div class="card-links">${saveButton("scientist", s.id)}</div>
    </div>
  </article>`;
}

function openingCard(v: SiteVacancy, m?: Match): string {
  const person = v.scientist_id ? peopleById.get(v.scientist_id) : undefined;
  return `
  <article class="vacancy-card">
    <div class="card-top">
      <div>
        <div class="tags-row">
          ${isNew(v) ? `<span class="tag tag-new">${esc(t("new"))}</span>` : ""}
          ${level(v.degree_level)}${matchBadge(m)}
          <span class="tag tag-field">${esc(t(v.field))}</span>
          <span class="tag">${esc(v.subfield)}</span>
          ${v.funding_info ? `<span class="tag tag-funded">${esc(t("funded"))}</span>` : ""}
          ${deadlineBadge(v)}
        </div>
        <h3 class="vacancy-title" dir="auto">${esc(v.title)}</h3>
      </div>
      <span class="country-badge">${flag(v.country_code)} ${esc(countryName(v.country_code, v.country))}</span>
    </div>
    <p class="vacancy-meta-row">
      ${v.institution_name ? `<span>${esc(v.institution_name)}</span>` : ""}
      ${person ? `<span>${esc(t("supervisor"))}: <button type="button" class="inline-link link-reset" data-action="profile" data-id="${esc(person.id)}">${esc(person.name)}</button></span>` : v.scientist_name ? `<span>${esc(t("supervisor"))}: ${esc(v.scientist_name)}</span>` : ""}
    </p>
    <p class="card-summary" dir="auto">${esc(v.description)}</p>
    ${v.source === "lab-crawler" ? `<p class="mono-meta">${esc(t("auto_note"))}</p>` : ""}
    <div class="card-footer">
      <span class="mono-meta">${esc(t("found_on"))}: ${esc(date(v.detected_at))}</span>
      <div class="card-links">
        ${v.deadline ? `<button type="button" class="btn btn-sm btn-secondary" data-action="calendar" data-id="${esc(v.id)}">${esc(t("add_calendar"))}</button>` : ""}
        ${saveButton("vacancy", v.id)}
        ${external(v.apply_url ?? v.source_url, t("apply"), "btn btn-primary btn-sm")}
      </div>
    </div>
  </article>`;
}

const updateCard = (u: SiteUpdate) => `
  <article class="vacancy-card">
    <div class="card-top">
      <div class="tags-row">
        <span class="update-type">${esc(t(`up_${u.update_type}`))}</span>
        <h3 class="card-heading"><button type="button" class="scientist-name link-reset" data-action="profile" data-id="${esc(u.scientist_id)}">${esc(u.scientist_name)}</button></h3>
        ${u.institution_name ? `<span class="tag">${esc(u.institution_name)}</span>` : ""}
      </div>
      <span class="mono-meta">${esc(date(u.detected_at))}</span>
    </div>
    <p class="card-summary" dir="auto">${esc(u.summary)}</p>
    <div class="card-footer">${external(u.url, t("lab_page"))}</div>
  </article>`;

// ---------- filter panel ----------

function counted<T>(items: T[], key: (item: T) => string | null | undefined): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function select(key: FilterKey, options: Array<[string, number]>, label: (v: string) => string): string {
  if (filters[key] && !options.some(([v]) => v === filters[key])) options.push([filters[key], 0]);
  return `
  <div class="filter-group">
    <label class="filter-label" for="f-${key}">${esc(t(key === "inst" ? "institute" : key))}</label>
    <select class="select" id="f-${key}" data-filter="${key}">
      <option value="">${esc(t("all"))}</option>
      ${options.map(([v, n]) => `<option value="${esc(v)}"${filters[key] === v ? " selected" : ""}>${esc(label(v))} (${number(n)})</option>`).join("")}
    </select>
  </div>`;
}

const check = (key: FilterKey, label: string) => `
  <label class="check-row"><input type="checkbox" id="f-${key}" data-filter="${key}"${filters[key] ? " checked" : ""}> ${esc(t(label))}</label>`;

function filterPanel(): string {
  const people = tab === "scientists";
  // Each list counts what the other filters leave over, so no choice is a dead end.
  const without = (...keys: FilterKey[]) => {
    const f = { ...filters };
    for (const k of keys) f[k] = "";
    return people ? filterPeople(f) : filterOpenings(f);
  };
  type Item = SiteScientist | SiteVacancy;
  const fieldOf = (i: Item) => ("primary_field" in i ? i.primary_field : i.field);
  const subfields = (without("subfield") as Item[]).flatMap((i) => ("subfields" in i ? i.subfields : [i.subfield]));
  const levels = people
    ? (without("level") as SiteScientist[]).flatMap((s) => [
        ...new Set((openingsByPerson.get(s.id) ?? []).map((v) => v.degree_level)),
      ])
    : (without("level") as SiteVacancy[]).map((v) => v.degree_level);
  const active = Object.entries(filters).filter(([k, v]) => v && k !== "sort").length;

  return `
  <details class="filter-rail" id="filter-rail"${matchMedia("(min-width: 961px)").matches || load("doomx_filters_open", false) ? " open" : ""}>
    <summary class="filter-heading">${esc(t("filters"))}${active ? ` (${number(active)})` : ""}</summary>
    <div class="filter-body">
      <div class="filter-group">
        <label class="filter-label" for="f-q">${esc(t("search"))}</label>
        <input class="input" type="search" id="f-q" data-filter="q" value="${esc(filters.q)}" placeholder="${esc(t("search_ph"))}" autocomplete="off">
      </div>
      <div class="filter-group">
        <label class="filter-label" for="interests">${esc(t("interests"))}</label>
        <textarea class="input" id="interests" rows="2" maxlength="600" dir="auto" placeholder="${esc(t("interests_ph"))}" aria-describedby="interests-help">${esc(interests)}</textarea>
        <p class="help" id="interests-help">${esc(t("interests_help"))}</p>
      </div>
      ${select("field", counted(without("field", "subfield") as Item[], fieldOf), t)}
      ${select("level", counted(levels, (x) => x), t)}
      ${select("region", counted(without("region", "country") as Item[], (i) => regionOf(i.country_code)), t)}
      ${select("country", counted(without("country") as Item[], (i) => (i.country_code === "UN" ? "" : i.country_code)), (c) => `${flag(c)} ${countryName(c)}`)}
      ${people ? select("inst", counted(without("inst") as Item[], (i) => i.institution_name), (x) => x) : ""}
      ${select("subfield", counted(subfields, (x) => x), (x) => x)}
      ${people ? check("hiring", "only_hiring") + check("email", "only_email") : check("funded", "only_funded")}
      <button type="button" class="text-link-btn" data-action="reset">${esc(t("reset"))}</button>
    </div>
  </details>`;
}

function resultsPane(): string {
  const people = tab === "scientists";
  const list = people ? filterPeople(filters) : filterOpenings(filters);
  const scores = interests ? (people ? matchPeople : matchOpenings)(interests) : null;
  const sorts = [...(interests ? ["match"] : []), ...(people ? ["openings", "name"] : ["recent", "deadline"])];
  const sort = sorts.includes(filters.sort) ? filters.sort : sorts[0];
  const shown = list.slice(0, visible);
  const cards = people
    ? `<div class="cards-grid">${(shown as SiteScientist[]).map((s) => personCard(s, scores?.get(s.id))).join("")}</div>`
    : `<div class="cards-stack">${(shown as SiteVacancy[]).map((v) => openingCard(v, scores?.get(v.id))).join("")}</div>`;
  return `
    <div class="results-toolbar">
      <p class="results-meta" role="status">${esc(t("results"))}: <strong>${number(list.length)}</strong></p>
      <div class="toolbar-controls">
        <button type="button" class="btn btn-secondary btn-sm" data-action="save-search">${esc(t("save_search"))}</button>
        <button type="button" class="btn btn-secondary btn-sm" data-action="csv">${esc(t("export_csv"))}</button>
        <label class="sort-label">${esc(t("sort"))}
          <select class="select" id="f-sort" data-filter="sort">${sorts.map((s) => `<option value="${s}"${s === sort ? " selected" : ""}>${esc(t(`sort_${s}`))}</option>`).join("")}</select>
        </label>
      </div>
    </div>
    ${list.length ? cards : `<div class="empty-state"><p>${esc(t("no_results"))}</p><button type="button" class="btn btn-primary btn-sm" data-action="reset">${esc(t("reset"))}</button></div>`}
    ${list.length > shown.length ? `<div class="more"><button type="button" class="btn btn-primary" data-action="more">${esc(t("load_more"))} (${number(list.length - shown.length)})</button></div>` : ""}`;
}

// ---------- other tabs ----------

function countriesTab(): string {
  const spots = data.countries.flatMap((c) => {
    const geo = data.centroids[c.country_code];
    return geo ? [{ ...c, x: ((geo.lng + 180) / 360) * 900, y: ((90 - geo.lat) / 180) * 420 }] : [];
  });
  const most = Math.max(1, ...data.countries.map((c) => c.scientists_count));
  return `
  <div class="panel map-panel" aria-hidden="true">
    <svg viewBox="0 20 900 366">
      <g class="land">
        <path d="M95,70L235,55L275,95L265,145L220,175L185,205L145,190L110,130Z"/><path d="M245,220L315,245L330,300L295,375L265,380L250,315L235,255Z"/>
        <path d="M415,75L515,65L545,105L510,145L445,148L415,120Z"/><path d="M420,165L515,165L555,220L525,315L480,340L445,290L415,220Z"/>
        <path d="M530,65L775,70L810,135L760,195L675,215L605,210L555,175L535,120Z"/><path d="M720,265L815,270L825,335L755,345L715,310Z"/>
      </g>
      ${spots.map((c) => `<g class="spot" data-action="country" data-tab="scientists" data-id="${esc(c.country_code)}"><circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${Math.min(20, 5 + Math.sqrt(c.scientists_count) * 0.45).toFixed(1)}"/><title>${esc(countryName(c.country_code, c.country))}: ${number(c.scientists_count)}</title></g>`).join("")}
    </svg>
  </div>
  <div class="country-grid">
    ${data.countries
      .map(
        (c) => `
      <article class="country-card">
        <div class="country-card-head"><h3 class="country-card-title">${flag(c.country_code)} ${esc(countryName(c.country_code, c.country))}</h3><span class="mono-meta">${esc(t(regionOf(c.country_code)))}</span></div>
        <div class="country-bar-track"><div class="country-bar-fill" style="width:${Math.max(3, Math.round((c.scientists_count / most) * 100))}%"></div></div>
        <div class="card-footer">
          <button type="button" class="text-link-btn" data-action="country" data-tab="scientists" data-id="${esc(c.country_code)}">${esc(t("tab_scientists"))} (${number(c.scientists_count)})</button>
          ${c.open_vacancies_count ? `<button type="button" class="text-link-btn" data-action="country" data-tab="vacancies" data-id="${esc(c.country_code)}">${esc(t("tab_vacancies"))} (${number(c.open_vacancies_count)})</button>` : ""}
        </div>
      </article>`
      )
      .join("")}
  </div>`;
}

const updatesTab = () =>
  data.updates.length
    ? `<div class="cards-stack">${data.updates.slice(0, visible).map(updateCard).join("")}</div>
       ${data.updates.length > visible ? `<div class="more"><button type="button" class="btn btn-primary" data-action="more">${esc(t("load_more"))}</button></div>` : ""}`
    : `<div class="empty-state">${esc(t("no_updates"))}</div>`;

const savedPeople = () =>
  data.scientists.filter((s) => bookmarks.has(`scientist:${s.id}`) || progress[s.id]);
const savedOpenings = () => data.vacancies.filter((v) => bookmarks.has(`vacancy:${v.id}`));

function describeSearch(s: SavedSearch): string {
  const f = parseFilters(s.query);
  const parts = [
    f.q && `“${f.q}”`,
    f.field && t(f.field),
    f.level && t(f.level),
    f.region && t(f.region),
    f.country && countryName(f.country),
    f.inst,
    f.subfield,
    f.hiring && t("only_hiring"),
    f.funded && t("only_funded"),
    f.email && t("only_email"),
  ].filter(Boolean);
  return [t(`tab_${s.tab}`), ...(parts.length ? parts : [t("all")])].join(" · ");
}

function savedTab(): string {
  const people = savedPeople();
  const openings = savedOpenings();
  const openIds = new Set(openings.map((v) => v.id));
  const closed = [...bookmarks].filter((b) => b.startsWith("vacancy:") && !openIds.has(b.slice(8)));
  const feeds = data.feeds
    .map((f) => `<a class="tag" href="${ROOT}feeds/${esc(f.slug)}.xml">${esc(f.slug === "all" ? t("all") : f.region ? t(f.region) : t(f.label))}</a>`)
    .join("");
  return `
  <div class="stack">
    <section class="panel">
      <h2 class="panel-title">${esc(t("saved_searches"))}</h2>
      ${searches
        .map((s, i) => {
          const f = parseFilters(s.query);
          const fresh = (s.tab === "vacancies"
            ? filterOpenings(f)
            : filterPeople(f).flatMap((p) => openingsByPerson.get(p.id) ?? [])
          ).filter((v) => v.detected_at > s.seenAt).length;
          return `<div class="saved-search"><button type="button" class="inline-link link-reset" data-action="run-search" data-id="${i}">${esc(describeSearch(s))}</button>${fresh ? `<span class="tag tag-new">${esc(t("new"))}: ${number(fresh)}</span>` : ""}<button type="button" class="text-link-btn" data-action="remove-search" data-id="${i}">${esc(t("remove"))}</button></div>`;
        })
        .join("")}
      <p class="help">${esc(t("rss_help"))}</p>
      <div class="tags-row">${feeds}</div>
    </section>
    ${!people.length && !openings.length && !closed.length ? `<div class="empty-state">${esc(t("saved_empty"))}</div>` : ""}
    ${closed
      .map(
        (b) => `<div class="alert alert-error">${esc(t("closed_since"))} ${esc(savedTitles[b.slice(8)] ?? "")} <button type="button" class="text-link-btn" data-action="save" data-type="vacancy" data-id="${esc(b.slice(8))}">${esc(t("remove"))}</button></div>`
      )
      .join("")}
    ${openings.length ? `<section><div class="results-toolbar"><h2 class="panel-title">${esc(t("saved_openings"))} (${number(openings.length)})</h2><button type="button" class="btn btn-secondary btn-sm" data-action="calendar-all">${esc(t("add_calendar"))}</button></div><div class="cards-stack">${openings.map((v) => openingCard(v)).join("")}</div></section>` : ""}
    ${people.length ? `<section><div class="results-toolbar"><h2 class="panel-title">${esc(t("saved_people"))} (${number(people.length)})</h2><button type="button" class="btn btn-secondary btn-sm" data-action="csv">${esc(t("export_csv"))}</button></div>
      ${people
        .map((s) => {
          const p = progress[s.id];
          const days = p?.status === "Emailed" && p.at ? Math.floor((Date.now() - Date.parse(p.at)) / 86_400_000) : 0;
          return days >= 10
            ? `<p class="alert alert-info"><button type="button" class="inline-link link-reset" data-action="profile" data-id="${esc(s.id)}">${esc(s.name)}</button>: ${esc(t("follow_up", number(days)))}</p>`
            : "";
        })
        .join("")}
      <div class="cards-grid">${people.map((s) => personCard(s)).join("")}</div></section>` : ""}
  </div>`;
}

// ---------- profile dialog ----------

function draftFor(s: SiteScientist) {
  return buildOutreachDraft({
    intent,
    professorName: s.name,
    institution: s.institution_name,
    field: s.primary_field,
    subfield: s.subfields[0] ?? s.primary_field,
    researchSummary: s.research_summary,
    senderName: sender.name,
    background: sender.background,
  });
}

function profileBody(s: SiteScientist): string {
  const open = openingsByPerson.get(s.id) ?? [];
  const log = data.updates.filter((u) => u.scientist_id === s.id);
  const draft = draftFor(s);
  const status = progress[s.id]?.status ?? "None";
  return `
  <div class="card-top">
    <div>
      <p class="hero-kicker">${esc(t(s.primary_field))} · ${flag(s.country_code)} ${esc(countryName(s.country_code, s.country))}</p>
      <h2 class="page-title" id="profile-name">${esc(s.name)}</h2>
      <p class="scientist-role">${esc([s.title, s.institution_name, s.city].filter(Boolean).join(" · "))}</p>
    </div>
    <button type="button" class="btn btn-secondary btn-sm" data-action="close" autofocus>✕ ${esc(t("close"))}</button>
  </div>
  <div class="card-links profile-links">
    ${saveButton("scientist", s.id)}
    ${isProfile(s.lab_url) ? external(s.lab_url, t("lab_page"), "btn btn-primary btn-sm") : ""}
    ${s.orcid ? external(`https://orcid.org/${s.orcid}`, "ORCID", "btn btn-secondary btn-sm") : ""}
    <label class="sort-label">${esc(t("outreach"))}
      <select class="select" id="progress">${PROGRESS.map((p) => `<option value="${p}"${p === status ? " selected" : ""}>${esc(t(`st_${p}`))}</option>`).join("")}</select>
    </label>
  </div>
  <div class="tags-row">${s.subfields.map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>
  <p class="profile-summary" dir="auto">${esc(s.research_summary)}</p>
  <h3 class="panel-title">${esc(t("stat_openings"))}</h3>
  ${open.length ? `<div class="cards-stack">${open.map((v) => openingCard(v)).join("")}</div>` : `<p class="help">${esc(t("no_openings"))}</p>`}
  <h3 class="panel-title">${esc(t("draft"))}</h3>
  ${s.email ? `<p class="mono-meta">${esc(s.email)}</p>` : ""}
  ${s.email_kind === "shared" ? `<p class="alert alert-info">${esc(t("office_note"))}</p>` : ""}
  <div class="chip-grid" role="group">${INQUIRY_TYPES.map((k) => `<button type="button" class="filter-chip ${k === intent ? "active" : ""}" aria-pressed="${k === intent}" data-action="intent" data-id="${k}">${esc(k === "JRF" || k === "Internship" ? k : t(k))}</button>`).join("")}</div>
  <div class="form-grid">
    <div class="form-field"><label class="filter-label" for="sender-name">${esc(t("your_name"))}</label><input class="input" id="sender-name" value="${esc(sender.name)}" autocomplete="name"></div>
    <div class="form-field"><label class="filter-label" for="sender-background">${esc(t("your_background"))}</label><input class="input" id="sender-background" value="${esc(sender.background)}"></div>
  </div>
  <label class="filter-label" for="draft-subject">${esc(t("subject"))}</label>
  <input class="input" id="draft-subject" lang="en" dir="ltr" value="${esc(draft.subject)}">
  <label class="filter-label" for="draft-body">${esc(t("message"))}</label>
  <textarea class="input" id="draft-body" lang="en" dir="ltr" rows="12">${esc(draft.body)}</textarea>
  <div class="card-links">
    ${s.email ? `<button type="button" class="btn btn-primary btn-sm" data-action="mail">✉ ${esc(t("open_mail"))}</button>` : ""}
    <button type="button" class="btn btn-secondary btn-sm" data-action="copy">${esc(t("copy"))}</button>
  </div>
  ${log.length ? `<h3 class="panel-title">${esc(t("page_log"))}</h3><div class="timeline">${log.slice(0, 8).map((u) => `<div class="timeline-item"><span class="update-type">${esc(t(`up_${u.update_type}`))}</span> <span class="mono-meta">${esc(date(u.detected_at))}</span><p dir="auto">${esc(u.summary)}</p></div>`).join("")}</div>` : ""}`;
}

function renderProfile() {
  const dialog = $<HTMLDialogElement>("profile")!;
  const person = openId ? peopleById.get(openId) : undefined;
  if (!person) {
    openId = null;
    if (dialog.open) dialog.close();
    return;
  }
  const scroll = dialog.scrollTop;
  dialog.innerHTML = `<div class="dialog-body">${profileBody(person)}</div>`;
  if (!dialog.open) dialog.showModal();
  else dialog.scrollTop = scroll;
}

// ---------- page ----------

function shell(): string {
  const s = data.stats;
  const stats: Array<[number, string]> = [
    [s.total_scientists, t("tab_scientists")],
    [s.total_open_vacancies, t("stat_openings")],
    [s.phd_vacancies, t("PhD")],
    [s.postdoc_vacancies, t("PostDoc")],
    [s.total_countries, t("tab_countries")],
  ];
  return `
  <a class="skip-link" href="#content" data-action="skip">${esc(t("skip"))}</a>
  <header class="site-header"><div class="container header-inner">
    <a href="#scientists" class="brand"><span class="brand-mark" aria-hidden="true">D</span><span class="brand-name">DoomX Academia</span></a>
    <nav class="nav-links" aria-label="DoomX Academia">
      ${TABS.map((x) => `<a class="nav-link ${x === tab ? "active" : ""}" href="#${x}"${x === tab ? ' aria-current="page"' : ""}>${esc(t(`tab_${x}`))}</a>`).join("")}
    </nav>
    <div class="header-actions">
      <select class="select" id="lang" aria-label="${esc(t("language"))}">${LANGUAGES.map(([code, name]) => `<option value="${code}" lang="${code}"${code === lang ? " selected" : ""}>${name}</option>`).join("")}</select>
      <button type="button" class="btn btn-secondary btn-sm" data-action="theme" aria-label="${esc(t("theme"))}" title="${esc(t("theme"))}"><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button>
    </div>
  </div></header>
  <main id="content" tabindex="-1">
  <section class="page-hero"><div class="container">
    <h1 class="page-title">${esc(t("title"))}</h1>
    <p class="page-subtitle">${esc(t("subtitle"))}</p>
    <dl class="stats-strip">${stats.map(([n, label]) => `<div class="stat-card"><dt class="stat-label">${esc(label)}</dt><dd class="stat-value">${number(n)}</dd></div>`).join("")}</dl>
  </div></section>
  <div class="main-content"><div class="container" id="view"></div></div>
  </main>
  <footer class="site-footer"><div class="container footer-inner">
    <span>${esc(t("updated"))}: ${esc(new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.generatedAt)))}</span>
    <span class="card-links"><a class="inline-link" href="${ROOT}feeds/all.xml">${esc(t("rss"))}</a>${external("https://github.com/rakeshnaik1109-cloud/DoomX", "GitHub")}</span>
  </div></footer>`;
}

const heading = (key: string) => `<h2 class="sr-only">${esc(t(key))}</h2>`;

function renderView() {
  const view = $("view")!;
  if (tab === "scientists" || tab === "vacancies") {
    view.innerHTML = `<div class="explorer-layout">${filterPanel()}<section id="results" aria-labelledby="results-title"><h2 class="sr-only" id="results-title">${esc(t("results"))}</h2><div id="results-body">${resultsPane()}</div></section></div>`;
  } else if (tab === "countries") view.innerHTML = heading("tab_countries") + countriesTab();
  else if (tab === "updates") view.innerHTML = heading("tab_updates") + updatesTab();
  else view.innerHTML = savedTab();
}

/** Redraws everything but keeps the keyboard focus where it was. */
function render() {
  const focused = document.activeElement?.id;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = `${t(`tab_${tab}`)} – DoomX Academia`;
  $("app")!.innerHTML = shell();
  renderView();
  renderProfile();
  if (focused) $(focused)?.focus({ preventScroll: true });
}

function renderResults() {
  const pane = $("results-body");
  if (pane) pane.innerHTML = resultsPane();
}

// ---------- events ----------

function toggleSaved(type: string, id: string) {
  const key = `${type}:${id}`;
  if (bookmarks.delete(key)) {
    if (type === "scientist") delete progress[id];
    else delete savedTitles[id];
  } else {
    bookmarks.add(key);
    if (type === "vacancy") savedTitles[id] = data.vacancies.find((v) => v.id === id)?.title ?? "";
  }
  store("doomx_bookmarks", [...bookmarks]);
  store("doomx_outreach", progress);
  store("doomx_saved_titles", savedTitles);
}

function setProgress(id: string, status: string) {
  if (status === "None") delete progress[id];
  else {
    progress[id] = { status, at: new Date().toISOString() };
    bookmarks.add(`scientist:${id}`);
  }
  store("doomx_outreach", progress);
  store("doomx_bookmarks", [...bookmarks]);
}

function exportCsv() {
  if (tab === "vacancies") {
    const rows = filterOpenings(filters).map((v) => [
      v.title, v.degree_level, v.field, v.subfield, v.institution_name, v.country,
      v.deadline, v.scientist_name, v.apply_url, v.detected_at.slice(0, 10),
    ]);
    const head = ["Title", "Level", "Field", "Subfield", "Institution", "Country", "Deadline", "Contact", "Link", "Found"];
    return download("doomx-openings.csv", "text/csv;charset=utf-8", toCsv([head, ...rows]));
  }
  const people = tab === "saved" ? savedPeople() : filterPeople(filters);
  const rows = people.map((s) => [
    s.name, s.title, s.primary_field, s.subfields.join("; "), s.institution_name, s.city, s.country,
    s.email, s.email_kind === "shared" ? "office" : s.email ? "personal" : "", s.lab_url,
    openingsByPerson.get(s.id)?.length ?? 0, progress[s.id]?.status ?? "", progress[s.id]?.at.slice(0, 10) ?? "",
  ]);
  const head = ["Name", "Title", "Field", "Subfields", "Institution", "City", "Country", "Email", "Email type", "Lab page", "Openings", "Progress", "Progress date"];
  download("doomx-scientists.csv", "text/csv;charset=utf-8", toCsv([head, ...rows]));
}

function exportCalendar(items: SiteVacancy[]) {
  const dated = items.filter((v) => v.deadline);
  if (!dated.length) return toast(t("no_results"));
  const ics = buildDeadlineCalendar(
    dated.map((v) => ({
      id: v.id, title: v.title, institution: v.institution_name, deadline: v.deadline, url: v.apply_url ?? v.source_url,
    }))
  );
  download("doomx-deadlines.ics", "text/calendar;charset=utf-8", ics);
}

function go(next: Partial<Filters>, to: Tab = tab) {
  tab = to;
  filters = { ...FILTER_DEFAULTS, ...next };
  visible = PAGE_SIZE;
  syncHash(true);
  render();
}

const fieldValue = (id: string) => $<HTMLInputElement>(id)?.value ?? "";

const actions: Record<string, (el: HTMLElement) => void> = {
  skip: () => $("content")?.focus(),
  profile: (el) => {
    openId = el.dataset.id!;
    syncHash(true);
    renderProfile();
  },
  close: () => $<HTMLDialogElement>("profile")!.close(),
  save: (el) => {
    const { type, id } = el.dataset;
    toggleSaved(type!, id!);
    renderView();
    if (openId) renderProfile();
    // The button was redrawn: put the focus back on its replacement.
    const scope = openId ? $("profile")! : document;
    scope.querySelector<HTMLElement>(`[data-action="save"][data-type="${type}"][data-id="${CSS.escape(id!)}"]`)?.focus();
  },
  more: () => {
    visible += PAGE_SIZE;
    if (tab === "updates") renderView();
    else renderResults();
  },
  reset: () => {
    interests = "";
    store("doomx_interests", "");
    go({});
  },
  country: (el) => go({ country: el.dataset.id! }, el.dataset.tab as Tab),
  csv: exportCsv,
  calendar: (el) => exportCalendar(data.vacancies.filter((v) => v.id === el.dataset.id)),
  "calendar-all": () => exportCalendar(savedOpenings()),
  "save-search": () => {
    const entry: SavedSearch = {
      tab: tab === "vacancies" ? "vacancies" : "scientists",
      query: filterQuery({ ...filters, sort: "" }),
      seenAt: new Date().toISOString(),
    };
    searches = [entry, ...searches.filter((s) => s.tab !== entry.tab || s.query !== entry.query)].slice(0, 30);
    store("doomx_searches", searches);
    toast(`${t("saved")}: ${describeSearch(entry)}`);
  },
  "run-search": (el) => {
    const s = searches[Number(el.dataset.id)];
    s.seenAt = new Date().toISOString();
    store("doomx_searches", searches);
    go(parseFilters(s.query), s.tab);
  },
  "remove-search": (el) => {
    searches.splice(Number(el.dataset.id), 1);
    store("doomx_searches", searches);
    renderView();
  },
  intent: (el) => {
    intent = el.dataset.id as InquiryType;
    renderProfile();
    $("profile")!.querySelector<HTMLElement>(`[data-action="intent"][data-id="${intent}"]`)?.focus();
  },
  mail: () => {
    const person = peopleById.get(openId!)!;
    location.href = mailtoLink(person.email!, fieldValue("draft-subject"), fieldValue("draft-body"));
    if (["None", "Saved"].includes(progress[person.id]?.status ?? "None")) {
      setProgress(person.id, "Drafted");
      $<HTMLSelectElement>("progress")!.value = "Drafted";
    }
  },
  copy: () => {
    navigator.clipboard
      .writeText(`${fieldValue("draft-subject")}\n\n${fieldValue("draft-body")}`)
      .then(() => toast(t("copied")))
      .catch(() => $<HTMLTextAreaElement>("draft-body")?.select());
  },
  theme: () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store("doomx_theme", next);
  },
  retry: () => location.reload(),
};

document.addEventListener("click", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-action]");
  if (!el) {
    if (e.target === $("profile")) $<HTMLDialogElement>("profile")!.close();
    return;
  }
  if (el.tagName === "A") e.preventDefault();
  actions[el.dataset.action!]?.(el);
});

let typing = 0;
document.addEventListener("input", (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === "sender-name" || el.id === "sender-background") {
    sender[el.id === "sender-name" ? "name" : "background"] = el.value;
    store("doomx_sender", sender);
    const draft = draftFor(peopleById.get(openId!)!);
    $<HTMLInputElement>("draft-subject")!.value = draft.subject;
    $<HTMLTextAreaElement>("draft-body")!.value = draft.body;
    return;
  }
  if (el.id !== "f-q" && el.id !== "interests") return;
  clearTimeout(typing);
  typing = window.setTimeout(() => {
    if (el.id === "f-q") filters.q = el.value;
    else {
      interests = el.value.trim();
      store("doomx_interests", interests);
      if (filters.sort === "match") filters.sort = "";
    }
    visible = PAGE_SIZE;
    syncHash(false);
    renderResults();
  }, 160);
});

document.addEventListener("change", (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === "lang") {
    lang = el.value as Lang;
    regionNames = null;
    store("doomx_lang", lang);
    return render();
  }
  if (el.id === "progress") {
    setProgress(openId!, el.value);
    renderView();
    return;
  }
  const key = el.dataset.filter as FilterKey | undefined;
  if (!key || key === "q") return;
  filters[key] = el.type === "checkbox" ? (el.checked ? "1" : "") : el.value;
  // Narrower choices may not exist under the new one.
  if (key === "field") filters.subfield = "";
  if (key === "region") filters.country = filters.inst = "";
  if (key === "country") filters.inst = "";
  visible = PAGE_SIZE;
  syncHash(true);
  render();
});

document.addEventListener(
  "toggle",
  (e) => {
    const el = e.target as HTMLDetailsElement;
    if (el.id === "filter-rail") store("doomx_filters_open", el.open);
  },
  true
);

$<HTMLDialogElement>("profile")!.addEventListener("close", () => {
  if (!openId) return;
  openId = null;
  syncHash(true);
});

window.addEventListener("popstate", () => {
  if (!data || location.hash === "#content") return;
  const before = tab;
  readHash();
  render();
  if (tab !== before) window.scrollTo(0, 0);
});

// ---------- start ----------

document.documentElement.dataset.theme =
  load<string>("doomx_theme", "") ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

async function start() {
  try {
    const res = await fetch(`${ROOT}data.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = (await res.json()) as SiteData;
  } catch (err) {
    console.error(err);
    $("app")!.innerHTML = `<main class="main-content"><div class="container"><div class="alert alert-error" role="alert">${esc(t("load_error"))} <button type="button" class="btn btn-secondary btn-sm" data-action="retry">${esc(t("retry"))}</button></div></div></main>`;
    return;
  }
  // The snapshot may be hours old, so drop deadlines that passed since.
  data.vacancies = data.vacancies.filter((v) => !isExpired(v.deadline));
  for (const s of data.scientists) peopleById.set(s.id, s);
  for (const v of data.vacancies) {
    if (!v.scientist_id) continue;
    openingsByPerson.set(v.scientist_id, [...(openingsByPerson.get(v.scientist_id) ?? []), v]);
  }
  const lazy = (build: () => (text: string) => Map<string, Match>) => {
    let match: ((text: string) => Map<string, Match>) | null = null;
    let last: [string, Map<string, Match>] | null = null;
    return (text: string) => {
      match ??= build();
      if (last?.[0] !== text) last = [text, match(text)];
      return last![1];
    };
  };
  matchPeople = lazy(() =>
    createMatcher(
      data.scientists.map((s) => ({
        id: s.id,
        parts: [[s.subfields.join(" "), 1], [s.research_summary ?? "", 0.9], [s.primary_field, 0.5]],
      }))
    )
  );
  matchOpenings = lazy(() =>
    createMatcher(
      data.vacancies.map((v) => ({
        id: v.id,
        parts: [[v.title, 1], [v.subfield, 1], [v.description, 0.7], [v.field, 0.5]],
      }))
    )
  );
  readHash();
  render();
  // Reloading the page soon after should not clear the "new" marks.
  if (!previousVisit || Date.now() - Date.parse(previousVisit) > 6 * 3600_000) {
    store("doomx_last_visit", new Date().toISOString());
  }
}

void start();

