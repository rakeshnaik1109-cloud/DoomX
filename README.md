# DoomX Academia

Unified global scientist directory, lab webpage change-detection monitor, and academic vacancy tracker across **Physics**, **Computer Science**, **Biology & Life Sciences**, **Chemistry**, **Mathematics**, and **Earth & Climate Science**. Built with **Next.js 16 (App Router, TypeScript)** and Node.js built-in SQLite (`node:sqlite`).

## Features (Phases 1–4)

- **Global Multi-Field Scientist Index (`/`):** Search and filter researchers worldwide by **Academic Field**, **Subfield**, **Country**, and **Open Vacancy Level** (`PhD`, `PostDoc`, `Master`, `Faculty`).
- **Live Vacancy Board (`/vacancies`):** Browse open PhD, PostDoc, Master, and Faculty positions linked directly to host institutions and supervising scientists, sorted by recency or deadline.
- **Scientist Dossiers & Profile Claiming (`/scientists/[id]`):** Research focus, affiliation, ORCID / INSPIRE-HEP / official webpage links, open positions, discovered lab subpages, webpage update history, and **"✎ Claim / Update Profile"** verification.
- **Interactive Global Footprint (`/countries`):** Equirectangular world activity map and country-level breakdown filterable by academic field.
- **Self-Hosted Webpage Diff Monitor (`/updates` & `npm run crawl`):** Respectful `robots.txt`-aware crawler with conditional HTTP headers (`ETag` / `Last-Modified`), SHA-256 content diffing, recruitment subpage discovery, and offline deterministic vacancy extraction.
- **Watchlist & Custom RSS Alerts (`/watchlist`):** One-click bookmarking for scientists and vacancies, plus custom saved search alert rules with live JSON & RSS 2.0 XML feeds (`/api/alerts/feed`).
- **Community Lab Registration (`/submit`):** Register a research group webpage across any academic discipline and publish open positions.

## Getting Started

Requires **Node.js 22+** (for `node:sqlite`).

```bash
npm install
npm run seed:all   # Seed all 6 academic fields from INSPIRE-HEP, ORCID, Europe PMC & ROR v2
npm run dev        # Start development server on http://localhost:3000
```

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
- `npm run seed` — Ingest Physics scientists, institutions, and open vacancies
- `npm run seed:all` — Ingest all 6 academic disciplines globally
- `npm run crawl` — Refresh open sources and run the webpage diff monitor across registered lab URLs

## Automated Scheduling (No Cloud Account Required)

Included in [.github/workflows/crawl-monitor.yml](.github/workflows/crawl-monitor.yml) is a scheduled GitHub Actions workflow (`0 */6 * * *`) that runs `npm run crawl` automatically every 6 hours, or you can schedule `npm run crawl` via `cron` on any Linux host.
