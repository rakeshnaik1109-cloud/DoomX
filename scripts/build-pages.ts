import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/lib/db";
import { syncMultiFieldFromOpenSources } from "../src/lib/ingest/multi-field";
import {
  ACADEMIC_FIELDS,
  COUNTRY_CENTROIDS,
} from "../src/lib/physics-taxonomy";
import {
  getCountryBreakdown,
  getDirectoryStats,
  getRecentWebpageUpdates,
} from "../src/lib/queries";
import type { DegreeLevel, Scientist, Vacancy } from "../src/lib/types";

const OUT_DIR = path.join(process.cwd(), "pages-dist");

async function main() {
  const db = getDb();
  const countRow = db
    .prepare(`SELECT COUNT(*) AS c FROM scientists`)
    .get<{ c: number }>();

  if (!countRow || countRow.c === 0) {
    console.log("Database empty — running multi-field seed first...");
    await syncMultiFieldFromOpenSources("ALL");
  }

  const stats = getDirectoryStats();
  const countries = getCountryBreakdown("ALL");
  const updates = getRecentWebpageUpdates(80);

  const rawScientists = db
    .prepare(
      `
      SELECT
        s.*,
        (SELECT COUNT(*) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_vacancies_count,
        (SELECT GROUP_CONCAT(v.degree_level) FROM vacancies v WHERE v.scientist_id = s.id AND v.status = 'open') AS open_degrees
      FROM scientists s
      ORDER BY open_vacancies_count DESC, CASE WHEN s.lab_url IS NOT NULL THEN 1 ELSE 0 END DESC, s.last_webpage_update_at DESC, s.name ASC
    `
    )
    .all<Record<string, unknown>>()
    .map((r) => {
      let subfields: string[] = [];
      let arxivCategories: string[] = [];
      try {
        subfields = JSON.parse(String(r.subfields || "[]"));
      } catch {
        subfields = [];
      }
      try {
        arxivCategories = JSON.parse(String(r.arxiv_categories || "[]"));
      } catch {
        arxivCategories = [];
      }
      const openDegrees = (
        r.open_degrees
          ? Array.from(new Set(String(r.open_degrees).split(",").filter(Boolean)))
          : []
      ) as DegreeLevel[];
      return {
        id: String(r.id),
        name: String(r.name),
        title: String(r.title || "Researcher"),
        primary_field: String(r.primary_field || "Physics"),
        subfields,
        arxiv_categories: arxivCategories,
        institution_name: r.institution_name ? String(r.institution_name) : null,
        country: String(r.country),
        country_code: String(r.country_code),
        city: r.city ? String(r.city) : null,
        orcid: r.orcid ? String(r.orcid) : null,
        inspire_id: r.inspire_id ? String(r.inspire_id) : null,
        email: r.email ? String(r.email) : null,
        homepage_url: r.homepage_url ? String(r.homepage_url) : null,
        lab_url: r.lab_url ? String(r.lab_url) : null,
        research_summary: r.research_summary ? String(r.research_summary) : null,
        last_webpage_update_at: r.last_webpage_update_at
          ? String(r.last_webpage_update_at)
          : null,
        webpage_status: String(r.webpage_status || "active") as Scientist["webpage_status"],
        source: String(r.source || "inspire-hep"),
        open_vacancies_count: Number(r.open_vacancies_count || 0),
        open_degree_levels: openDegrees,
      } satisfies Partial<Scientist> & { id: string };
    });

  const vacancies = db
    .prepare(
      `SELECT * FROM vacancies WHERE status = 'open' ORDER BY updated_at DESC, detected_at DESC`
    )
    .all<Vacancy>()
    .map((r) => ({ ...r }));

  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "");

  // Copy core design tokens CSS and adapt font-family fallbacks for static page
  const globalsCss = fs.readFileSync(
    path.join(process.cwd(), "src/app/globals.css"),
    "utf8"
  );
  const staticCss = `:root {
  --font-serif: "Newsreader", Georgia, serif;
  --font-sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
}\n${globalsCss}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(17, 23, 32, 0.52);
  backdrop-filter: blur(4px);
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.modal-card {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  max-width: 780px;
  width: 100%;
  max-height: 88vh;
  overflow-y: auto;
  padding: 26px;
  box-shadow: 0 24px 60px rgba(17, 23, 32, 0.22);
}
`;
  fs.writeFileSync(path.join(OUT_DIR, "styles.css"), staticCss);

  const payload = {
    generatedAt: new Date().toISOString(),
    stats,
    fields: ACADEMIC_FIELDS.map((f) => f.id),
    centroids: COUNTRY_CENTROIDS,
    countries,
    scientists: rawScientists,
    vacancies,
    updates,
  };
  fs.writeFileSync(path.join(OUT_DIR, "data.json"), JSON.stringify(payload));

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>DoomX Academia — Global Scientist Directory &amp; Vacancy Tracker</title>
  <meta name="description" content="Unified global directory of scientists across Physics, Computer Science, Biology, Chemistry, Mathematics, and Earth Science with live PhD, PostDoc, and Master vacancies." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Newsreader:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a href="#scientists" class="brand" id="nav-brand">
        <span class="brand-mark">D</span>
        <span class="brand-text">
          <span class="brand-name">DoomX Academia</span>
          <span class="brand-sub">Global Scientist &amp; Vacancy Index</span>
        </span>
      </a>
      <nav class="nav-links" aria-label="Main navigation">
        <button type="button" class="nav-link active" data-tab="scientists">Scientists</button>
        <button type="button" class="nav-link" data-tab="vacancies">PhD &amp; PostDoc Vacancies</button>
        <button type="button" class="nav-link" data-tab="countries">Global Footprint</button>
        <button type="button" class="nav-link" data-tab="updates">Webpage Feed</button>
        <button type="button" class="nav-link" data-tab="watchlist">Watchlist</button>
      </nav>
      <div class="header-actions">
        <a href="https://github.com/rakeshnaik1109-cloud/DoomX" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">GitHub Repo ↗</a>
      </div>
    </div>
  </header>

  <div class="field-ribbon">
    <div class="container field-ribbon-inner" id="field-ribbon"></div>
  </div>

  <section class="page-hero">
    <div class="container">
      <div class="hero-top">
        <div>
          <div class="hero-kicker">Published Static Snapshot · Auto-Updated Every 6 Hours via GitHub Actions</div>
          <h1 class="page-title">University Professors, Scientists &amp; Open Academic Positions</h1>
          <p class="page-subtitle">
            Indexing professors and research groups across global universities in Physics, Computer Science, Biology, Chemistry, Mathematics, and Earth Science—with direct faculty webpages and live PhD, PostDoc, and Master vacancies.
          </p>
        </div>
        <div class="card-links">
          <button type="button" class="btn btn-primary" id="cta-india-physics">🇮🇳 India Physics Faculty →</button>
          <button type="button" class="btn btn-secondary" id="cta-vacancies">Browse Open Vacancies</button>
          <button type="button" class="btn btn-secondary" id="cta-watchlist">★ Watchlist</button>
        </div>
      </div>
      <div class="stats-strip" id="stats-strip"></div>
    </div>
  </section>

  <main class="main-content">
    <div class="container" id="app-root">
      <div class="panel">Loading DoomX Academia global index...</div>
    </div>
  </main>

  <div id="modal-root"></div>

  <footer class="site-footer">
    <div class="container footer-inner">
      <div><strong>DoomX Academia</strong> — Unified Global Scientist Directory &amp; Academic Vacancy Tracker</div>
      <div class="mono-meta" id="footer-meta">Loading snapshot timestamp...</div>
    </div>
  </footer>

  <script>
    const state = {
      data: null,
      tab: "scientists",
      q: "",
      field: "ALL",
      role: "ALL",
      subfield: "ALL",
      country: "ALL",
      institute: "ALL",
      degree: "ALL",
      sort: "vacancies",
      visibleCount: 60,
      selectedCountry: null,
      draftIntent: "PhD",
      draftSciId: null,
      bookmarks: JSON.parse(localStorage.getItem("doomx_bookmarks") || "[]"),
      outreach: JSON.parse(localStorage.getItem("doomx_outreach") || "{}"),
      alerts: JSON.parse(localStorage.getItem("doomx_alerts") || "[]")
    };

    function esc(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function isDirectLabUrl(url) {
      if (!url || !/^https?:\\/\\//i.test(url)) return false;
      if (/^https?:\\/\\/(?:www\\.)?orcid\\.org\\//i.test(url)) return false;
      if (/^https?:\\/\\/inspirehep\\.net\\/authors\\//i.test(url)) return false;
      if (/^https?:\\/\\/europepmc\\.org\\b/i.test(url)) return false;
      try {
        const u = new URL(url);
        const p = u.pathname.replace(/\\/+$/, "");
        if (!p && !u.search && !/^(web|home|labs?|groups?)\\./i.test(u.hostname) && !/\\.(github\\.io|gitlab\\.io|pages\\.dev)$/i.test(u.hostname)) return false;
        return true;
      } catch { return false; }
    }

    function flag(code) {
      if (!code || code.length !== 2) return "🌐";
      const u = code.toUpperCase();
      if (!/^[A-Z]{2}$/.test(u)) return "🌐";
      return String.fromCodePoint(...u.split("").map((c) => 127397 + c.charCodeAt(0)));
    }

    function isBookmarked(type, id) {
      return state.bookmarks.includes(type + ":" + id);
    }

    function toggleBookmark(type, id) {
      const key = type + ":" + id;
      if (state.bookmarks.includes(key)) {
        state.bookmarks = state.bookmarks.filter((x) => x !== key);
      } else {
        state.bookmarks.unshift(key);
      }
      localStorage.setItem("doomx_bookmarks", JSON.stringify(state.bookmarks));
      render();
    }

    function renderStats() {
      const s = state.data.stats;
      document.getElementById("stats-strip").innerHTML = [
        [s.total_scientists, "Scientists Indexed"],
        [s.professors_count || 0, "Professors & Faculty"],
        [s.total_countries, "Countries Represented"],
        [s.phd_vacancies, "Open PhD Vacancies"],
        [s.postdoc_vacancies, "Open PostDoc Positions"],
        [s.master_vacancies, "Open Master Openings"]
      ].map(([v, l]) => '<div class="stat-card"><div class="stat-value">' + v + '</div><div class="stat-label">' + l + '</div></div>').join("");

      document.getElementById("footer-meta").textContent = "Snapshot updated: " + state.data.generatedAt.slice(0, 16).replace("T", " ") + " UTC";
    }

    function renderRibbon() {
      const ribbon = document.getElementById("field-ribbon");
      const pills = ['<span class="field-ribbon-label">Academic Fields</span>'];
      pills.push('<button type="button" class="field-pill ' + (state.field === "ALL" ? "active" : "") + '" onclick="setField(\\'ALL\\')">All Disciplines</button>');
      for (const f of state.data.fields) {
        pills.push('<button type="button" class="field-pill ' + (state.field === f ? "active" : "") + '" onclick="setField(\\'' + esc(f) + '\\')"><span>' + esc(f) + '</span><span class="field-pill-tag">Live</span></button>');
      }
      ribbon.innerHTML = pills.join("");
    }

    window.setField = function(f) {
      state.field = f;
      state.subfield = "ALL";
      state.visibleCount = 60;
      render();
    };

    window.setInstitute = function(inst) {
      state.institute = inst;
      state.visibleCount = 60;
      render();
    };

    window.loadMoreScientists = function() {
      state.visibleCount += 60;
      renderResultsOnly();
    };

    window.setTab = function(t) {
      state.tab = t;
      state.visibleCount = 60;
      document.querySelectorAll(".nav-link").forEach((el) => {
        el.classList.toggle("active", el.dataset.tab === t);
      });
      render();
    };

    function buildColdEmailDraft(sci, intent) {
      const topic = (sci.research_summary || "")
        .replace(/^.*?(?:Research|Focus):\\s*/i, "")
        .split(/[.;]/)[0]
        .trim()
        .slice(0, 90) || (sci.subfields[0] || sci.primary_field);
      const inst = sci.institution_name || "your institution";
      const subjectMap = {
        PhD: "Prospective PhD Student Inquiry - " + topic + " (" + inst + ")",
        PostDoc: "Postdoctoral Research Inquiry - " + topic,
        Master: "Master's Thesis / Project Inquiry - " + topic,
        JRF: "Application / Inquiry for JRF or Project Associate - " + topic,
        Internship: "Research Internship Inquiry - " + topic
      };
      const roleMap = {
        PhD: "I am writing to express my strong interest in joining your research group at " + inst + " as a PhD student.",
        PostDoc: "I am writing to inquire about potential postdoctoral opportunities in your research group at " + inst + ".",
        Master: "I am writing to ask whether you are accepting Master's / thesis students in your group at " + inst + ".",
        JRF: "I am writing to inquire about open JRF / Project Associate positions in your group at " + inst + ".",
        Internship: "I am writing to ask whether you have research internship openings in your group at " + inst + "."
      };
      const subject = subjectMap[intent] || subjectMap.PhD;
      const body = "Dear Prof. " + sci.name + ",\\n\\n" + (roleMap[intent] || roleMap.PhD) + "\\n\\nI reviewed your research in " + sci.primary_field + ", especially " + topic + ", which aligns closely with my background.\\n\\n[Briefly add your degree, university, key skills/tools, and 1 relevant project or paper.]\\n\\nI have attached my CV for your consideration. Could you let me know if openings are available for the upcoming cycle?\\n\\nSincerely,\\n[Your Name]\\n[University / Program]";
      return { subject, body };
    }

    window.setDraftIntent = function(intent) {
      state.draftIntent = intent;
      if (state.draftSciId) window.openProfile(state.draftSciId);
    };

    window.copyDraftText = function(textId, btnId, label) {
      const el = document.getElementById(textId);
      const btn = document.getElementById(btnId);
      if (!el) return;
      navigator.clipboard.writeText(el.value || el.textContent || "").then(() => {
        if (btn) {
          btn.textContent = "✓ Copied";
          setTimeout(() => { btn.textContent = label; }, 1600);
        }
      });
    };

    window.setOutreachStatus = function(id, status) {
      if (!status || status === "None") delete state.outreach[id];
      else {
        state.outreach[id] = status;
        if (!isBookmarked("scientist", id)) {
          state.bookmarks.unshift("scientist:" + id);
          localStorage.setItem("doomx_bookmarks", JSON.stringify(state.bookmarks));
        }
      }
      localStorage.setItem("doomx_outreach", JSON.stringify(state.outreach));
      render();
    };

    window.exportScientistsCsv = function(scope) {
      const list = scope === "watchlist"
        ? state.data.scientists.filter((s) => isBookmarked("scientist", s.id) || state.outreach[s.id])
        : filteredScientists();
      const header = ["Name","Title","Field","Subfields","Institution","City","Country","Email","Lab/Faculty URL","Open Vacancies","Outreach Status"];
      const escCell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
      const rows = list.map((s) => [
        s.name, s.title, s.primary_field, s.subfields.join("; "),
        s.institution_name || "", s.city || "", s.country,
        s.email || "", s.lab_url || s.homepage_url || "",
        s.open_vacancies_count || 0, state.outreach[s.id] || "Not Contacted"
      ].map(escCell).join(","));
      const blob = new Blob([[header.join(","), ...rows].join("\\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = scope === "watchlist" ? "doomx-outreach-tracker.csv" : "doomx-scientists-export.csv";
      a.click();
      URL.revokeObjectURL(a.href);
    };

    window.openProfile = function(id) {
      const sci = state.data.scientists.find((s) => s.id === id);
      if (!sci) return;
      state.draftSciId = id;
      const vacs = state.data.vacancies.filter((v) => v.scientist_id === id);
      const upds = state.data.updates.filter((u) => u.scientist_id === id);
      const rawUrl = sci.lab_url || sci.homepage_url;
      const webpage = isDirectLabUrl(rawUrl) ? rawUrl : null;
      const draft = buildColdEmailDraft(sci, state.draftIntent || "PhD");
      const curStatus = state.outreach[id] || "None";
      const mailtoHref = sci.email
        ? "mailto:" + encodeURIComponent(sci.email) + "?subject=" + encodeURIComponent(draft.subject) + "&body=" + encodeURIComponent(draft.body)
        : null;
      const modal = document.getElementById("modal-root");
      modal.innerHTML = \`
        <div class="modal-backdrop" onclick="if(event.target===this) closeProfile()">
          <div class="modal-card">
            <div class="card-top" style="margin-bottom:14px">
              <div>
                <div class="hero-kicker">\${esc(sci.primary_field)} · \${flag(sci.country_code)} \${esc(sci.country)} \${sci.city ? "· " + esc(sci.city) : ""}</div>
                <h2 class="page-title" style="font-size:1.7rem">\${esc(sci.name)}</h2>
                <p class="scientist-role">\${esc(sci.title)} · \${esc(sci.institution_name || "Research Institute")}</p>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="closeProfile()">✕ Close</button>
            </div>
            <div class="tags-row" style="margin-bottom:14px">
              \${sci.subfields.map((sf) => '<span class="tag">' + esc(sf) + '</span>').join("")}
              \${sci.email ? '<a class="btn btn-secondary btn-sm" href="mailto:' + esc(sci.email) + '">✉ ' + esc(sci.email) + '</a>' : ""}
              \${webpage ? '<a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href="' + esc(webpage) + '">Lab / Faculty Page ↗</a>' : ""}
              \${sci.orcid ? '<a class="btn btn-secondary btn-sm" target="_blank" rel="noopener noreferrer" href="https://orcid.org/' + esc(sci.orcid) + '">ORCID ↗</a>' : ""}
              <select class="select" style="width:auto;padding:5px 8px;font-size:0.8rem" onchange="setOutreachStatus('\${esc(sci.id)}', this.value)" title="Track your outreach progress">
                \${["None","Saved","Drafted","Emailed","Replied","Interview"].map((st) => '<option value="' + st + '" ' + (curStatus === st ? 'selected' : '') + '>' + (st === "None" ? "Outreach: Track..." : "Status: " + st) + '</option>').join("")}
              </select>
            </div>
            <p style="color:var(--text-secondary);margin-bottom:18px">\${esc(sci.research_summary || "")}</p>
            <h3 class="panel-title">Open Vacancies (\${vacs.length})</h3>
            \${vacs.length === 0 ? '<p class="mono-meta" style="margin-bottom:16px">No open positions listed currently; webpage remains monitored.</p>' : vacs.map((v) => '<div class="timeline-item" style="margin-bottom:10px"><div class="timeline-head"><span class="degree-badge degree-' + esc(v.degree_level.split(" ")[0]) + '">' + esc(v.degree_level) + '</span>' + (v.deadline ? '<span class="mono-meta">Deadline: ' + esc(v.deadline) + '</span>' : '') + '</div><strong>' + esc(v.title) + '</strong><p style="font-size:0.85rem;color:var(--text-secondary);margin:6px 0">' + esc(v.description.slice(0, 260)) + '</p>' + (v.apply_url ? '<a target="_blank" rel="noopener noreferrer" class="inline-link" href="' + esc(v.apply_url) + '">Apply / Announcement ↗</a>' : '') + '</div>').join("")}
            <h3 class="panel-title" style="margin-top:18px">Approach Professor · Cold-Email Draft</h3>
            <div class="chip-grid" style="margin-bottom:10px">
              \${["PhD", "PostDoc", "Master", "JRF", "Internship"].map((k) => '<button type="button" class="filter-chip ' + ((state.draftIntent || "PhD") === k ? 'active' : '') + '" onclick="setDraftIntent(\\'' + k + '\\')">' + k + '</button>').join("")}
            </div>
            <div class="mono-meta" style="margin-bottom:4px">Subject:</div>
            <input id="modal-draft-subject" class="input" readonly value="\${esc(draft.subject)}" style="font-size:0.83rem;margin-bottom:8px" />
            <textarea id="modal-draft-body" class="input" rows="6" readonly style="font-size:0.82rem;line-height:1.45;margin-bottom:8px;font-family:inherit">\${esc(draft.body)}</textarea>
            <div class="card-links" style="margin-bottom:18px">
              \${mailtoHref ? '<a class="btn btn-primary btn-sm" href="' + esc(mailtoHref) + '" onclick="setOutreachStatus(\\'' + esc(sci.id) + '\\', \\'Drafted\\')">✉ Open in Mail App</a>' : ''}
              <button id="copy-body-btn" type="button" class="btn btn-secondary btn-sm" onclick="copyDraftText('modal-draft-body','copy-body-btn','Copy Draft')">Copy Draft</button>
              <button id="copy-subj-btn" type="button" class="btn btn-secondary btn-sm" onclick="copyDraftText('modal-draft-subject','copy-subj-btn','Copy Subject')">Copy Subject</button>
            </div>
            <h3 class="panel-title">Webpage Update Log (\${upds.length})</h3>
            \${upds.slice(0, 5).map((u) => '<div class="timeline-item" style="margin-bottom:8px"><div class="timeline-head"><span class="update-type">' + esc(u.update_type.replace("_", " ")) + '</span><span class="mono-meta">' + esc(u.detected_at.slice(0, 10)) + '</span></div><div style="font-size:0.84rem;color:var(--text-secondary)">' + esc(u.summary) + '</div></div>').join("") || '<p class="mono-meta">Profile verified.</p>'}
          </div>
        </div>
      \`;
    };

    window.closeProfile = function() {
      document.getElementById("modal-root").innerHTML = "";
    };

    function filteredScientists() {
      const q = state.q.trim().toLowerCase();
      let list = state.data.scientists.filter((s) => {
        if (state.field !== "ALL" && s.primary_field !== state.field) return false;
        if (state.role === "professor" && !/professor|principal investigator|faculty|reader/i.test(s.title || "")) return false;
        if (state.country !== "ALL" && s.country_code !== state.country) return false;
        if (state.institute !== "ALL" && s.institution_name !== state.institute) return false;
        if (state.subfield !== "ALL" && !s.subfields.includes(state.subfield)) return false;
        if (state.degree === "OPEN_ANY" && !(s.open_vacancies_count > 0)) return false;
        if (state.degree !== "ALL" && state.degree !== "OPEN_ANY" && !s.open_degree_levels.includes(state.degree)) return false;
        if (q) {
          const hay = (s.name + " " + (s.title || "") + " " + (s.institution_name || "") + " " + (s.city || "") + " " + s.country + " " + s.primary_field + " " + s.subfields.join(" ") + " " + (s.research_summary || "")).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      if (state.sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
      else if (state.sort === "updated") list.sort((a, b) => (b.last_webpage_update_at || "").localeCompare(a.last_webpage_update_at || ""));
      return list;
    }

    function filteredVacancies() {
      const q = state.q.trim().toLowerCase();
      let list = state.data.vacancies.filter((v) => {
        if (state.field !== "ALL" && v.field !== state.field) return false;
        if (state.country !== "ALL" && v.country_code !== state.country) return false;
        if (state.subfield !== "ALL" && v.subfield !== state.subfield) return false;
        if (state.degree !== "ALL" && state.degree !== "OPEN_ANY" && v.degree_level !== state.degree) return false;
        if (q) {
          const hay = (v.title + " " + v.description + " " + (v.institution_name || "") + " " + (v.scientist_name || "") + " " + v.country + " " + v.subfield).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      if (state.sort === "deadline") {
        list.sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"));
      }
      return list;
    }

    function renderFilterRail(mode) {
      const fieldCounts = {};
      const subfieldCounts = {};
      const countryCounts = {};
      const instCounts = {};
      const pool = mode === "scientists" ? state.data.scientists : state.data.vacancies;
      for (const item of pool) {
        const f = mode === "scientists" ? item.primary_field : item.field;
        fieldCounts[f] = (fieldCounts[f] || 0) + 1;
        if (state.field === "ALL" || f === state.field) {
          if (item.country_code && item.country_code !== "UN") {
            countryCounts[item.country_code] = { label: item.country, count: (countryCounts[item.country_code]?.count || 0) + 1 };
          }
          if (mode === "scientists" && (state.country === "ALL" || item.country_code === state.country) && item.institution_name) {
            instCounts[item.institution_name] = (instCounts[item.institution_name] || 0) + 1;
          }
          const sfs = mode === "scientists" ? item.subfields : [item.subfield];
          for (const sf of sfs) subfieldCounts[sf] = (subfieldCounts[sf] || 0) + 1;
        }
      }
      const degreeChips = mode === "scientists"
        ? [["ALL", "All"], ["OPEN_ANY", "Hiring Now"], ["PhD", "PhD"], ["PostDoc", "PostDoc"], ["Master", "Master"], ["Faculty", "Faculty"]]
        : [["ALL", "All Levels"], ["PhD", "PhD"], ["PostDoc", "PostDoc"], ["Master", "Master"], ["Faculty", "Faculty"], ["Research Assistant", "Research Assistant"]];

      return \`
        <aside class="filter-rail">
          <div class="filter-header">
            <h2 class="filter-heading">Filter \${mode === "scientists" ? "Directory" : "Vacancies"}</h2>
            <button type="button" class="text-link-btn" onclick="resetFilters()">Reset</button>
          </div>
          <div class="filter-group">
            <label class="filter-label" for="search-box">Search</label>
            <input id="search-box" class="input" type="search" placeholder="Name, IISc, IIT, Stanford, Cambridge..." value="\${esc(state.q)}" oninput="state.q=this.value;state.visibleCount=60;renderResultsOnly()" />
          </div>
          <div class="filter-group">
            <span class="filter-label">Academic Field</span>
            <div class="facet-scroll" style="max-height:175px">
              <button type="button" class="facet-item \${state.field === 'ALL' ? 'active' : ''}" onclick="setField('ALL')"><span class="facet-name">All Fields</span><span class="facet-count">\${pool.length}</span></button>
              \${Object.entries(fieldCounts).sort((a,b)=>b[1]-a[1]).map(([k,c]) => '<button type="button" class="facet-item ' + (state.field===k?'active':'') + '" onclick="setField(\\'' + esc(k) + '\\')"><span class="facet-name">' + esc(k) + '</span><span class="facet-count">' + c + '</span></button>').join("")}
            </div>
          </div>
          \${mode === "scientists" ? \`
          <div class="filter-group">
            <span class="filter-label">Academic Role</span>
            <div class="chip-grid">
              <button type="button" class="filter-chip \${state.role==='ALL'?'active':''}" onclick="state.role='ALL';state.visibleCount=60;render()">All Roles</button>
              <button type="button" class="filter-chip \${state.role==='professor'?'active':''}" onclick="state.role='professor';state.visibleCount=60;render()">Professors &amp; Faculty</button>
            </div>
          </div>
          \` : ""}
          <div class="filter-group">
            <span class="filter-label">Degree / Role Level</span>
            <div class="chip-grid">
              \${degreeChips.map(([v, l]) => '<button type="button" class="filter-chip ' + (state.degree===v?'active':'') + '" onclick="state.degree=\\'' + v + '\\';state.visibleCount=60;render()">' + l + '</button>').join("")}
            </div>
          </div>
          <div class="filter-group">
            <span class="filter-label">Country</span>
            <div class="facet-scroll">
              <button type="button" class="facet-item \${state.country==='ALL'?'active':''}" onclick="state.country='ALL';state.institute='ALL';state.visibleCount=60;render()"><span class="facet-name">🌐 All Countries</span></button>
              \${Object.entries(countryCounts).sort((a,b)=>b[1].count-a[1].count).map(([code, obj]) => '<button type="button" class="facet-item ' + (state.country===code?'active':'') + '" onclick="state.country=\\'' + code + '\\';state.institute=\\'ALL\\';state.visibleCount=60;render()"><span class="facet-name">' + flag(code) + ' ' + esc(obj.label) + '</span><span class="facet-count">' + obj.count + '</span></button>').join("")}
            </div>
          </div>
          \${mode === "scientists" ? \`
          <div class="filter-group">
            <span class="filter-label">University / Institute</span>
            <div class="facet-scroll">
              <button type="button" class="facet-item \${state.institute==='ALL'?'active':''}" onclick="setInstitute('ALL')"><span class="facet-name">All Institutes</span></button>
              \${Object.entries(instCounts).sort((a,b)=>b[1]-a[1]).slice(0, 35).map(([name, c]) => '<button type="button" class="facet-item ' + (state.institute===name?'active':'') + '" onclick="setInstitute(\\'' + esc(name).replace(/'/g, "\\\\'") + '\\')"><span class="facet-name">' + esc(name) + '</span><span class="facet-count">' + c + '</span></button>').join("")}
            </div>
          </div>
          \` : ""}
          <div class="filter-group">
            <span class="filter-label">Subfield</span>
            <div class="facet-scroll">
              <button type="button" class="facet-item \${state.subfield==='ALL'?'active':''}" onclick="state.subfield='ALL';state.visibleCount=60;render()"><span class="facet-name">All Subfields</span></button>
              \${Object.entries(subfieldCounts).sort((a,b)=>b[1]-a[1]).map(([k,c]) => '<button type="button" class="facet-item ' + (state.subfield===k?'active':'') + '" onclick="state.subfield=\\'' + esc(k) + '\\';state.visibleCount=60;render()"><span class="facet-name">' + esc(k) + '</span><span class="facet-count">' + c + '</span></button>').join("")}
            </div>
          </div>
        </aside>
      \`;
    }

    window.resetFilters = function() {
      state.q = "";
      state.field = "ALL";
      state.role = "ALL";
      state.subfield = "ALL";
      state.country = "ALL";
      state.institute = "ALL";
      state.degree = "ALL";
      state.visibleCount = 60;
      render();
    };

    function renderScientistsList(list) {
      const shown = Math.min(state.visibleCount, list.length);
      const topInsts = Object.entries(list.reduce((acc, s) => {
        if (s.institution_name) acc[s.institution_name] = (acc[s.institution_name] || 0) + 1;
        return acc;
      }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
      return \`
        \${topInsts.length > 1 ? '<div class="chip-grid" style="margin-bottom:12px"><button type="button" class="filter-chip ' + (state.institute === "ALL" ? "active" : "") + '" onclick="setInstitute(\\'ALL\\')">All (' + list.length + ')</button>' + topInsts.map(([n, c]) => '<button type="button" class="filter-chip ' + (state.institute === n ? "active" : "") + '" onclick="setInstitute(\\'' + esc(n).replace(/'/g, "\\\\'") + '\\')">' + esc(n) + ' (' + c + ')</button>').join("") + '</div>' : ''}
        <div class="results-toolbar">
          <div class="results-meta">Showing <strong>\${shown}</strong> of <strong>\${list.length}</strong> matching scientists</div>
          <div class="toolbar-controls">
            <button type="button" class="btn btn-secondary btn-sm" onclick="exportScientistsCsv('filtered')">⬇ Export CSV</button>
            <select class="select" style="width:auto" onchange="state.sort=this.value;render()">
              <option value="vacancies" \${state.sort==='vacancies'?'selected':''}>Most Open Vacancies</option>
              <option value="updated" \${state.sort==='updated'?'selected':''}>Recently Updated</option>
              <option value="name" \${state.sort==='name'?'selected':''}>Name (A-Z)</option>
            </select>
          </div>
        </div>
        <div class="cards-grid">
          \${list.slice(0, shown).map((s) => {
            const rawUrl = s.lab_url || s.homepage_url;
            const webpage = isDirectLabUrl(rawUrl) ? rawUrl : null;
            const st = state.outreach[s.id];
            return \`
            <article class="card">
              <div class="card-top">
                <div>
                  <a href="javascript:void(0)" onclick="openProfile('\${esc(s.id)}')" class="scientist-name">\${esc(s.name)}</a>
                  <p class="scientist-role">\${esc(s.title)} · \${esc(s.institution_name || "Global")}\${s.city ? ", " + esc(s.city) : ""}</p>
                </div>
                <span class="country-badge">\${flag(s.country_code)} \${esc(s.country_code)}</span>
              </div>
              <div class="tags-row">
                <span class="tag" style="background:var(--accent-soft);color:var(--accent);border-color:var(--accent-border);font-weight:600">\${esc(s.primary_field)}</span>
                \${s.subfields.slice(0,2).map((sf) => '<span class="tag">' + esc(sf) + '</span>').join("")}
                \${s.open_degree_levels.map((lvl) => '<span class="degree-badge degree-' + esc(lvl.split(" ")[0]) + '">Open ' + esc(lvl) + '</span>').join("")}
                \${st ? '<span class="degree-badge degree-PostDoc">● ' + esc(st) + '</span>' : ''}
              </div>
              <p class="card-summary">\${esc(s.research_summary || "")}</p>
              <div class="card-footer">
                <div class="card-links">
                  \${webpage ? '<a href="' + esc(webpage) + '" target="_blank" rel="noopener noreferrer" class="inline-link">Lab / Faculty Page ↗</a>' : '<span class="monitor-status"><span class="status-dot"></span><span>Active</span></span>'}
                  \${s.email ? '<a href="mailto:' + esc(s.email) + '" class="inline-link" title="' + esc(s.email) + '">✉ Email</a>' : ''}
                </div>
                <div class="card-links">
                  <button type="button" class="btn btn-sm \${isBookmarked('scientist', s.id) ? 'btn-primary' : 'btn-secondary'}" onclick="toggleBookmark('scientist', '\${esc(s.id)}')">\${isBookmarked('scientist', s.id) ? '★ Saved' : '☆ Save'}</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="openProfile('\${esc(s.id)}')">Profile\${s.open_vacancies_count ? ' (' + s.open_vacancies_count + ')' : ''}</button>
                </div>
              </div>
            </article>
          \`;
          }).join("")}
        </div>
        \${shown < list.length ? '<div style="display:flex;justify-content:center;gap:12px;margin-top:20px;flex-wrap:wrap"><button type="button" class="btn btn-primary" onclick="loadMoreScientists()">Load More (' + Math.min(60, list.length - shown) + ' more of ' + (list.length - shown) + ' remaining)</button><button type="button" class="btn btn-secondary" onclick="state.visibleCount=' + list.length + ';renderResultsOnly()">Show All ' + list.length + '</button></div>' : ''}
      \`;
    }

    function renderVacanciesList(list) {
      return \`
        <div class="results-toolbar">
          <div class="results-meta">Showing <strong>\${list.length}</strong> open academic vacancies</div>
          <select class="select" style="width:auto" onchange="state.sort=this.value;render()">
            <option value="recent" \${state.sort==='recent'?'selected':''}>Most Recent</option>
            <option value="deadline" \${state.sort==='deadline'?'selected':''}>Earliest Deadline</option>
          </select>
        </div>
        <div class="cards-stack">
          \${list.map((v) => \`
            <article class="vacancy-card">
              <div class="card-top">
                <div>
                  <div class="tags-row">
                    <span class="degree-badge degree-\${esc(v.degree_level.split(" ")[0])}">\${esc(v.degree_level)}</span>
                    <span class="tag" style="background:var(--accent-soft);color:var(--accent);border-color:var(--accent-border);font-weight:600">\${esc(v.field)}</span>
                    <span class="tag">\${esc(v.subfield)}</span>
                  </div>
                  <h3 class="vacancy-title" style="margin-top:6px">\${esc(v.title)}</h3>
                </div>
                <span class="country-badge">\${flag(v.country_code)} \${esc(v.country)}</span>
              </div>
              <div class="vacancy-meta-row">
                <span><strong>Institution:</strong> \${esc(v.institution_name || "Research Center")}</span>
                \${v.scientist_name && v.scientist_id ? '<span><strong>Supervisor:</strong> <a href="javascript:void(0)" class="inline-link" onclick="openProfile(\\'' + esc(v.scientist_id) + '\\')">' + esc(v.scientist_name) + '</a></span>' : ''}
                \${v.deadline ? '<span class="mono-meta">Deadline: ' + esc(v.deadline) + '</span>' : ''}
              </div>
              <p class="card-summary">\${esc(v.description)}</p>
              <div class="card-footer">
                <span class="mono-meta">Source: \${esc(v.source)} · Updated \${esc(v.updated_at.slice(0,10))}</span>
                <div class="card-links">
                  <button type="button" class="btn btn-sm \${isBookmarked('vacancy', v.id) ? 'btn-primary' : 'btn-secondary'}" onclick="toggleBookmark('vacancy', '\${esc(v.id)}')">\${isBookmarked('vacancy', v.id) ? '★ Saved' : '☆ Save'}</button>
                  \${v.apply_url ? '<a href="' + esc(v.apply_url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Apply / Announcement ↗</a>' : ''}
                </div>
              </div>
            </article>
          \`).join("")}
        </div>
      \`;
    }

    window.renderResultsOnly = function() {
      const container = document.getElementById("results-pane");
      if (!container) return render();
      container.innerHTML = state.tab === "scientists"
        ? renderScientistsList(filteredScientists())
        : renderVacanciesList(filteredVacancies());
    };

    function renderCountriesTab() {
      const countries = state.data.countries;
      const maxS = Math.max(1, ...countries.map((c) => c.scientists_count));
      const mapped = countries.map((c) => {
        const geo = state.data.centroids[c.country_code];
        if (!geo) return null;
        return { ...c, x: ((geo.lng + 180) / 360) * 900, y: ((90 - geo.lat) / 180) * 420, region: geo.region };
      }).filter(Boolean);
      const sel = mapped.find((m) => m.country_code === state.selectedCountry) || mapped[0];

      return \`
        <div class="panel" style="margin-bottom:24px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px">
            <div><h2 class="panel-title" style="margin-bottom:2px">Global Research Activity Map (\${countries.length} Countries)</h2><p style="font-size:0.86rem;color:var(--text-secondary)">Click any country marker to filter scientists or vacancies.</p></div>
            \${sel ? '<div class="tag" style="padding:8px 12px"><strong>' + flag(sel.country_code) + ' ' + esc(sel.country) + '</strong> &nbsp;·&nbsp; ' + sel.scientists_count + ' scientists · ' + sel.open_vacancies_count + ' open</div>' : ''}
          </div>
          <div style="width:100%;overflow-x:auto;background:#f4f6f9;border-radius:var(--radius-md);border:1px solid var(--border-subtle)">
            <svg viewBox="0 0 900 420" style="width:100%;height:auto;display:block;min-width:560px">
              <line x1="0" y1="210" x2="900" y2="210" stroke="#dde3ec" stroke-dasharray="4 4" />
              <line x1="450" y1="0" x2="450" y2="420" stroke="#dde3ec" stroke-dasharray="4 4" />
              <g fill="#e4dfd5" stroke="#cfc8ba">
                <path d="M 95,70 L 235,55 L 275,95 L 265,145 L 220,175 L 185,205 L 145,190 L 110,130 Z" />
                <path d="M 245,220 L 315,245 L 330,300 L 295,375 L 265,380 L 250,315 L 235,255 Z" />
                <path d="M 415,75 L 515,65 L 545,105 L 510,145 L 445,148 L 415,120 Z" />
                <path d="M 420,165 L 515,165 L 555,220 L 525,315 L 480,340 L 445,290 L 415,220 Z" />
                <path d="M 530,65 L 775,70 L 810,135 L 760,195 L 675,215 L 605,210 L 555,175 L 535,120 Z" />
                <path d="M 720,265 L 815,270 L 825,335 L 755,345 L 715,310 Z" />
              </g>
              \${mapped.map((m) => {
                const r = Math.min(18, 6 + Math.sqrt(m.scientists_count) * 2.2);
                const isSel = sel && m.country_code === sel.country_code;
                return '<g style="cursor:pointer" onclick="state.selectedCountry=\\'' + m.country_code + '\\';render()"><circle cx="' + m.x + '" cy="' + m.y + '" r="' + (r + 4) + '" fill="' + (isSel ? 'rgba(27,77,137,0.22)' : 'rgba(27,77,137,0.1)') + '"/><circle cx="' + m.x + '" cy="' + m.y + '" r="' + r + '" fill="' + (isSel ? '#133866' : '#1b4d89') + '" stroke="#fff" stroke-width="1.5"/><text x="' + m.x + '" y="' + (m.y + 3.5) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="#fff" font-family="monospace">' + m.country_code + '</text></g>';
              }).join("")}
            </svg>
          </div>
        </div>
        <div class="country-grid">
          \${countries.map((c) => {
            const pct = Math.max(8, Math.round((c.scientists_count / maxS) * 100));
            return \`
              <article class="country-card">
                <div class="country-card-head">
                  <div><div class="mono-meta">\${esc(state.data.centroids[c.country_code]?.region || "Global")}</div><h3 class="country-card-title">\${flag(c.country_code)} \${esc(c.country)}</h3></div>
                  <span class="country-badge">\${esc(c.country_code)}</span>
                </div>
                <div class="country-bar-track"><div class="country-bar-fill" style="width:\${pct}%"></div></div>
                <div class="tags-row">
                  <span class="tag"><strong>\${c.scientists_count}</strong>&nbsp;Scientists</span>
                  \${c.phd_count ? '<span class="degree-badge degree-PhD">' + c.phd_count + ' PhD</span>' : ''}
                  \${c.postdoc_count ? '<span class="degree-badge degree-PostDoc">' + c.postdoc_count + ' PostDoc</span>' : ''}
                  \${c.master_count ? '<span class="degree-badge degree-Master">' + c.master_count + ' Master</span>' : ''}
                </div>
                <div class="card-footer">
                  <button type="button" class="text-link-btn" onclick="state.country='\${c.country_code}';setTab('scientists')">Scientists →</button>
                  <button type="button" class="text-link-btn" onclick="state.country='\${c.country_code}';setTab('vacancies')">Vacancies (\${c.open_vacancies_count}) →</button>
                </div>
              </article>
            \`;
          }).join("")}
        </div>
      \`;
    }

    function renderUpdatesTab() {
      return \`
        <div class="cards-stack">
          \${state.data.updates.map((u) => \`
            <article class="vacancy-card">
              <div class="card-top">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                  <span class="update-type">\${esc(u.update_type.replace("_", " "))}</span>
                  <a href="javascript:void(0)" onclick="openProfile('\${esc(u.scientist_id)}')" class="scientist-name" style="font-size:1.08rem">\${esc(u.scientist_name)}</a>
                  \${u.institution_name ? '<span class="tag">' + esc(u.institution_name) + '</span>' : ''}
                  \${u.country_code ? '<span class="country-badge">' + flag(u.country_code) + ' ' + esc(u.country_code) + '</span>' : ''}
                </div>
                <span class="mono-meta">\${esc(u.detected_at.slice(0, 10))}</span>
              </div>
              <p style="font-size:0.92rem;color:var(--text-secondary)">\${esc(u.summary)}</p>
              <div class="card-footer">
                <a href="\${esc(u.url)}" target="_blank" rel="noopener noreferrer" class="inline-link">Source URL ↗</a>
                <button type="button" class="btn btn-secondary btn-sm" onclick="openProfile('\${esc(u.scientist_id)}')">Inspect Profile →</button>
              </div>
            </article>
          \`).join("")}
        </div>
      \`;
    }

    function renderWatchlistTab() {
      const savedScientists = state.data.scientists.filter((s) => isBookmarked("scientist", s.id) || state.outreach[s.id]);
      const savedVacancies = state.data.vacancies.filter((v) => isBookmarked("vacancy", v.id));
      const counts = { Saved: 0, Drafted: 0, Emailed: 0, Replied: 0, Interview: 0 };
      savedScientists.forEach((s) => {
        const st = state.outreach[s.id] || "Saved";
        if (counts[st] !== undefined) counts[st]++;
      });
      return \`
        <div style="display:flex;flex-direction:column;gap:24px">
          <section class="panel">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:12px">
              <h2 class="panel-title" style="margin-bottom:0">Personal Outreach Tracker (\${savedScientists.length} professors)</h2>
              <button type="button" class="btn btn-primary btn-sm" onclick="exportScientistsCsv('watchlist')">⬇ Export Outreach CSV</button>
            </div>
            <div class="tags-row">
              \${Object.entries(counts).map(([k, v]) => '<span class="tag"><strong>' + v + '</strong>&nbsp;' + k + '</span>').join("")}
            </div>
          </section>
          <section>
            <h2 class="panel-title">Saved Scientists &amp; Labs (\${savedScientists.length})</h2>
            \${savedScientists.length === 0 ? '<div class="empty-state">No scientists saved yet. Click <strong>☆ Save</strong> on any scientist card or pick an outreach status inside a professor modal.</div>' : renderScientistsList(savedScientists)}
          </section>
          <section>
            <h2 class="panel-title">Saved Vacancies (\${savedVacancies.length})</h2>
            \${savedVacancies.length === 0 ? '<div class="empty-state">No vacancies saved yet. Click <strong>☆ Save</strong> on any opening.</div>' : renderVacanciesList(savedVacancies)}
          </section>
        </div>
      \`;
    }

    function render() {
      if (!state.data) return;
      renderStats();
      renderRibbon();
      const root = document.getElementById("app-root");
      if (state.tab === "scientists") {
        root.innerHTML = '<div class="explorer-layout">' + renderFilterRail("scientists") + '<section id="results-pane">' + renderScientistsList(filteredScientists()) + '</section></div>';
      } else if (state.tab === "vacancies") {
        root.innerHTML = '<div class="explorer-layout">' + renderFilterRail("vacancies") + '<section id="results-pane">' + renderVacanciesList(filteredVacancies()) + '</section></div>';
      } else if (state.tab === "countries") {
        root.innerHTML = renderCountriesTab();
      } else if (state.tab === "updates") {
        root.innerHTML = renderUpdatesTab();
      } else if (state.tab === "watchlist") {
        root.innerHTML = renderWatchlistTab();
      }
    }

    document.querySelectorAll(".nav-link").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.tab));
    });
    document.getElementById("cta-vacancies").addEventListener("click", () => setTab("vacancies"));
    document.getElementById("cta-india-physics").addEventListener("click", () => {
      state.field = "Physics";
      state.country = "IN";
      state.role = "professor";
      state.subfield = "ALL";
      state.degree = "ALL";
      state.hasVacancy = false;
      setTab("scientists");
    });
    document.getElementById("cta-watchlist").addEventListener("click", () => setTab("watchlist"));

    fetch("./data.json")
      .then((r) => r.json())
      .then((json) => {
        state.data = json;
        render();
      })
      .catch((err) => {
        document.getElementById("app-root").innerHTML = '<div class="alert alert-error">Failed to load snapshot data: ' + esc(err.message) + '</div>';
      });
  </script>
</body>
</html>`;

  fs.writeFileSync(path.join(OUT_DIR, "index.html"), html);
  console.log(
    `Built GitHub Pages static bundle in ${OUT_DIR}: ${rawScientists.length} scientists, ${vacancies.length} open vacancies, ${countries.length} countries.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
