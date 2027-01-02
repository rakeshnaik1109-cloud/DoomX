# DoomX Academia

A directory of professors and open research positions (PhD, postdoc, Master, faculty) in Physics, Computer Science, Biology & Life Sciences, Chemistry, Mathematics, and Earth & Climate Science. It checks lab pages for changes and new openings.

There are two front ends over the same data:

- **The public site** (`site/`, built into `pages-dist/`): static, published to GitHub Pages. Everything personal stays in the visitor's browser.
- **The full app** (`src/app/`, Next.js 16 and the SQLite built into Node.js): adds lab registration, correction requests, watchlists without accounts and an API. Runs on any server.

## What visitors can do

- Filter by field, level, region, country, institute and funding. Every view has its own shareable link.
- Describe their research interests and get results ranked by fit.
- See days left until each deadline (counted anywhere on Earth) and add deadlines to a calendar.
- Save people, openings and searches, and see what is new since the last visit.
- Draft an email, track replies and get a reminder to follow up. Shared office addresses are marked.
- Follow RSS feeds by field, level or region, and download lists as CSV.
- Use the site in English, Hindi, Spanish, French, German, Portuguese, Chinese, Japanese or Arabic. Translations are in `site/i18n.ts`; corrections from native speakers are welcome.

## Getting started

Requires **Node.js 22.13 or newer**.

```bash
npm install
npm run seed:all     # load all six fields
npm run dev          # full app on http://localhost:3000
```

To build the public site:

```bash
npm run crawl        # refresh sources and check lab pages
npm run build:pages  # write pages-dist/
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Run or build the full app |
| `npm run seed` / `seed:all` | Load Physics only / all six fields |
| `npm run crawl` | Refresh sources, tidy the data, check lab pages, close old openings |
| `npm run build:pages` | Build the public site |
| `npm run moderate` | Review entries and corrections sent by visitors |
| `npm run lint` / `typecheck` / `test` / `test:site` | Checks, also run on GitHub for every push |

## Settings

All are optional environment variables.

| Name | Purpose |
| --- | --- |
| `DOOMX_ADMIN_TOKEN` | Secret for `/api/crawl`, `/api/sync` and `/api/admin/moderation`, sent as `Authorization: Bearer …`. Without it these are off in production. |
| `DOOMX_SITE_URL` | Public address, used in feeds. With `https://`, cookies are sent over HTTPS only. |
| `DOOMX_DB_PATH` | Database file. Default: `data/doomx.db` |
| `DOOMX_SNAPSHOT_DIR` | Folder of the bundled faculty snapshots. Default: `data` |
| `DOOMX_MIN_SCIENTISTS` | `build:pages` refuses to publish fewer people than this. Default: 500 |

## Where people come from

- **Department directories**, read from each university's own site: 25 institutes in India, 13 universities, RIKEN and the National Institute of Informatics in Japan, and 24 universities elsewhere. To add one, write an entry in `src/lib/ingest/directories.ts` and a test in `tests/directories.test.ts`.
- **The ORCID registry**, where researchers state their own post. Universities in `src/lib/ingest/universities.ts` are searched one after another: 83 institutions in Japan first, then 56 in other countries. Each run continues where the last one stopped.
- **INSPIRE and Wikidata**, for physics openings and well-known professors.

Sites whose `robots.txt` does not allow automatic reading are left out. If a directory cannot be read, its last good copy in `data/` is used. People no longer listed by their department are removed after 45 days.

## How lab pages are checked

- Pages are visited in rotation, longest-unchecked first, one at a time per website, following `robots.txt`.
- The first visit only records the page. Later visits compare it and report what was added.
- Openings are found with fixed rules, not AI. They need clear hiring language, and past deadlines are skipped. Mistakes are possible, so each one says it was found automatically.
- An opening is closed when its deadline passes or it disappears from its page.
- The crawler connects to public internet addresses only.

Entries and corrections from visitors wait in a queue until you approve them with `npm run moderate`.

## Publishing

`.github/workflows/deploy-pages.yml` refreshes the data every six hours and publishes the site. The database is kept between runs in the GitHub Actions cache; that is how changes are noticed. A push to `main` rebuilds the site from the stored data without checking pages again.

## Docker

```bash
docker build -t doomx .
docker run -p 3000:3000 -v doomx-data:/app/data -e DOOMX_ADMIN_TOKEN=change-me doomx
```
