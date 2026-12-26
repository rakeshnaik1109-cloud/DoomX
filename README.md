# DoomX Academia

Global scientist directory and academic vacancy tracker (starting with **Physics**), built with **Next.js 16 (App Router, TypeScript)** and Node.js built-in SQLite (`node:sqlite`).

## Features (Phases 1–3)

- **Global Scientist Index (`/`):** Search and filter physicists worldwide by country, physics subfield, and open degree level (`PhD`, `PostDoc`, `Master`, `Faculty`).
- **Live Vacancy Board (`/vacancies`):** Browse open PhD, PostDoc, Master, and Faculty positions linked directly to host institutions and supervising scientists, sorted by recency or deadline.
- **Scientist Dossiers (`/scientists/[id]`):** Research focus, affiliation, ORCID / INSPIRE-HEP / official webpage links, open positions, discovered lab subpages, and webpage update history.
- **Global Footprint (`/countries`):** Country and regional distribution of indexed physicists and open vacancies.
- **Self-Hosted Webpage Diff Monitor (`/updates` & `npm run crawl`):** Respectful `robots.txt`-aware crawler with conditional HTTP headers (`ETag` / `Last-Modified`), SHA-256 content diffing, recruitment subpage discovery, and offline deterministic vacancy extraction.
- **Community Lab Registration (`/submit`):** Register a research group webpage for monitoring and publish open academic positions.

## Getting Started

Requires **Node.js 22+** (for `node:sqlite`).

```bash
npm install
npm run seed    # Seed global Physics scientists & open vacancies from INSPIRE-HEP + ORCID
npm run dev     # Start development server on http://localhost:3000
```

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
- `npm run seed` — Ingest physicists, institutions, and open vacancies from INSPIRE-HEP & ORCID
- `npm run crawl` — Refresh open sources and run the webpage diff monitor across registered lab URLs

## Automated Scheduling (No Cloud Account Required)

Included in [.github/workflows/crawl-monitor.yml](.github/workflows/crawl-monitor.yml) is a scheduled GitHub Actions workflow (`0 */6 * * *`) that runs `npm run crawl` automatically every 6 hours, or you can schedule `npm run crawl` via `cron` on any Linux host.
