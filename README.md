# QueryLab

**Query sensitive data. Without uploading a byte.**

QueryLab is a local-first SQL workbench and chart canvas for CSV, TSV, JSON, NDJSON, and SQLite files — delivered as a single static site. Parsing, type inference, SQL execution, chart rendering, and exports all happen **inside your browser** (Web Worker + WebAssembly). There is no backend, no account, no telemetry, and no CDN dependency at runtime.

Drop in a private spreadsheet, a production export, or a SQLite dump, write real SQLite-flavored SQL against it, turn the result into a chart, and publish the whole thing to **GitHub Pages** for anyone to use — free.

[![CI](https://github.com/While1729/querylab/actions/workflows/ci.yml/badge.svg)](https://github.com/While1729/querylab/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](LICENSE)
![Runtime: 100% browser-side](https://img.shields.io/badge/runtime-100%25%20browser--side-0f766e)
![Zero uploads](https://img.shields.io/badge/data%20uploads-zero-f59e0b)
![Deploy: GitHub Pages ready](https://img.shields.io/badge/deploy-GitHub%20Pages%20ready-0f766e)
[Try the live demo](https://while1729.github.io/querylab/) · [简体中文](README_zh.md) · [GitHub](https://github.com/While1729/querylab)

![QueryLab landing page](docs/screenshots/landing.png)

## Why QueryLab?

Most CSV-online tools ask you to upload your file to someone else's server. Local desktop tools ask you to install Python, DuckDB, or a database driver first. QueryLab sits in the gap:

- **100% browser-local.** Files are read with the File API, parsed in memory, and loaded into a SQLite database compiled to WebAssembly running in a dedicated Web Worker. Nothing is sent over the network.
- **Zero install.** Open a URL and start querying. No account, no CLI, no backend process, no Docker.
- **Static by design.** The production build is a folder of plain files (`dist/`) with relative asset paths, so it works on GitHub Pages project sites, custom domains, or any static host without reconfiguration.
- **Offline-capable WASM.** `sql-wasm.wasm` is copied from `node_modules/sql.js` into `public/` at install/build time and served from the same origin as the app. No third-party CDN is contacted while the app runs.
- **Real SQL, not a filter box.** Multi-statement scripts, joins, CTEs, window functions, views, indexes — whatever SQLite 3 supports — executed in one atomic batch per run.

## Features

### Import & schema

- Drag and drop files anywhere on the window, or use the file picker. Multiple files can be imported into one workspace.
- Supported formats: `.csv`, `.tsv`, `.tab`, `.json`, `.ndjson`, `.jsonl`, `.sqlite`, `.sqlite3`, `.db` (up to 100 MB per file).
- **CSV / TSV / delimited text:** RFC 4180 quoting, escaped quotes, embedded newlines, UTF-8 BOM, CRLF/LF, semicolon delimiter detection, padded short rows, deduplicated headers.
- **JSON:** arrays of objects (keys unioned across rows), objects of arrays (split into multiple tables), single objects, arrays of primitives, mixed arrays, and newline-delimited JSON fallback.
- **SQLite files:** binary databases are deserialized as-is, keeping tables, rows, views, indexes, and triggers intact.
- **Type inference:** values are inspected column by column and mapped to `INTEGER`, `REAL`, `BOOLEAN`, `DATE`, `DATETIME`, or `TEXT`. Leading-zero codes (`00742`) and integers outside the safe JavaScript range stay `TEXT`, impossible dates are rejected, and blank values become `NULL` in typed columns.
- **Schema Explorer:** every table with its row count, column names and inferred types, a one-click `SELECT * … LIMIT 100` preview, per-table drop, and a full workspace reset.

### Sample datasets

Three deterministic datasets load instantly from memory, each with ready-to-run preset queries:

| Dataset | Tables | Preset queries |
| --- | --- | --- |
| **E-commerce Orders** | `orders` (240 rows), `products` (12 rows) | Monthly revenue trend · Revenue by region · Channel mix · Top products by revenue |
| **GitHub OSS Metrics** | `repos` (24 rows), `weekly_activity` (288 rows) | Weekly star growth · Top 10 repositories · Stars by language · PR merge rate by repo |
| **Student Scores** | `students` (48 rows), `scores` (240 rows) | Subject averages · Class averages · Grade distribution · Study hours vs. score |

Loading a sample always starts from a clean workspace, so samples never leak tables into each other.

### SQL editor

- CodeMirror 6 editor with SQLite syntax highlighting, schema-aware autocomplete, bracket matching, auto-closing brackets, line numbers, active-line highlighting, line wrapping, and `Ctrl/⌘ + Enter` to run.
- **Multi-statement scripts** run sequentially; every statement that returns rows gets its own result tab, and each result reports its own execution time.
- **Error line location:** syntax and missing-table/column errors are mapped back to the offending line, which is underlined in the editor and reported with its line number.
- **Atomic mutation batches:** if a multi-statement script containing writes fails halfway, the whole batch is rolled back.
- **History & saved queries:** the latest 60 runs (SQL, status, elapsed time, row count) and up to 50 starred queries are stored in `localStorage`. Load any entry back into the editor with one click.

### Results, charts & exports

- **Paginated result table** (50 / 100 / 250 rows per page) with sticky headers, per-column type indicators, right-aligned numbers, and explicit `NULL` badges. Large result sets are capped at 50,000 rows per statement and marked as truncated.
- **Four chart types** rendered as dependency-free responsive SVG: bar, line, scatter, and donut/pie. Pick any columns for the X and Y axes; QueryLab suggests a sensible starting chart (bar for categories, line for time dimensions, scatter for numeric pairs, donut for shares) and reports filtered or grouped data through inline chart notes. Hover any mark for a tooltip.
- **One-click export** of the active result set:
  - **CSV** — RFC 4180 quoting, CRLF line endings, UTF-8 BOM for Excel compatibility.
  - **JSON** — array of objects, `null` preserved, duplicate column names disambiguated.
  - **Markdown report** — title, timestamp, SQL in a fenced block, aligned Markdown table, row/truncation notes, and properly escaped cells.

### Experience

- Polished landing page with a live product preview, plus a full keyboard-friendly workbench.
- Responsive layout: the Schema Explorer becomes a slide-over drawer on narrow screens, and the workbench is usable down to phone widths.
- Toast notifications, engine boot/error screens with a retry action, and friendly validation messages for empty, oversized, or malformed files.

## Quick start

Requirements: **Node.js ≥ 20.19** and npm.

```bash
npm install        # also copies sql-wasm.wasm into public/
npm run dev        # start the Vite dev server
```

Production build and local preview:

```bash
npm run build      # outputs a static site to dist/
npm run preview    # serve dist/ locally
```

### All scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Copy WASM if needed, then build the static site to `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the Vitest unit suite once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Build, then run the Playwright E2E suite |
| `npm run verify` | `typecheck` + unit tests + E2E |
| `node scripts/capture-screenshots.mjs` | Re-capture the README screenshots into `docs/screenshots/` (starts a preview server if needed) |

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + Enter` / `⌘ + Enter` | Run the SQL in the editor |
| `Tab` | Insert indentation in the editor (Esc then Tab moves focus) |
| `Escape` | Close the History drawer or dismiss the autocomplete popup |

## Privacy model

QueryLab is built so that **your data never leaves your machine**:

| Item | Where it lives | Leaves the browser? |
| --- | --- | --- |
| Imported files (CSV/TSV/JSON/SQLite) | In-memory SQLite database inside a Web Worker | Never |
| SQL queries and result sets | Web Worker memory, then rendered in the page | Never |
| Query history & favorites | `localStorage` in your browser | Never |
| App code, WASM, worker | Static files served from the same origin as the page | Only as ordinary page-asset requests to the host |
| Analytics / telemetry / third-party fonts / CDNs | None | None |

Closing or reloading the tab wipes the in-memory database; only the SQL history/favorites survive in `localStorage` (use *Clear* in the History drawer to remove them). When you export a result, the file is generated in the page and downloaded directly via a Blob URL.

> Note: when QueryLab is hosted on GitHub Pages, GitHub sees standard HTTP requests for the static assets just like any other website. The contents of your files are never part of those requests.

## Deploy to GitHub Pages

The repository ships with a ready workflow at `.github/workflows/ci.yml` that typechecks, runs unit tests, builds, runs Playwright E2E, and deploys `dist/` to GitHub Pages on every push to `main`.

1. Create a new GitHub repository and push this project to the `main` branch.
2. In the repository, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. Push to `main` (or run the workflow manually from the **Actions** tab). Once the `verify` job is green, the `deploy` job publishes the site to `https://<user>.github.io/<repo>/`.

Why there is no base-path configuration to fiddle with: `vite.config.ts` sets `base` to `process.env.VITE_BASE ?? './'`, so every asset is referenced relatively. The same `dist/` works at a project subpath (`/querylab/`), a custom domain root, or any folder on a static host. The E2E suite even boots the production bundle under a simulated `/querylab/` subpath to guard this behavior. If you prefer an absolute base, build with `VITE_BASE=/your-subpath/ npm run build`.

No Pages setup? Upload `dist/` to Netlify, Cloudflare Pages, Vercel, or any web server — it is entirely static.

## Tech stack

- **React 19** + **TypeScript 5.9** + **Vite 7**
- **Tailwind CSS 3.4** with a custom editorial "paper & forest ink" design system
- **sql.js 1.17** (SQLite compiled to WebAssembly), bundled locally and loaded inside a **module Web Worker**
- **CodeMirror 6** (`@codemirror/lang-sql`) for the SQL editor
- **lucide-react** icons
- **Hand-written SVG charts** — no charting library
- **Vitest** + **Playwright** for tests; **GitHub Actions** for CI and Pages deployment

## Testing & verification

```bash
npm run verify
```

The verification pipeline covers three layers:

1. **Static types** — `tsc --noEmit` with strict settings.
2. **Unit tests (Vitest, 7 files / 63 tests)** — CSV/TSV parsing and edge cases, JSON/NDJSON parsing, column type inference, SQL statement splitting and error-line location, the SQL engine against real `sql.js` WASM (multi-statement execution, result caps, rollback of failed mutation batches, SQLite import/export, BLOB normalization), CSV/JSON/Markdown export formatting, chart data preparation, and every built-in sample preset.
3. **End-to-end tests (Playwright, 9 scenarios)** against the production build in real Chromium:
   - landing page positioning and sample catalog;
   - loading the e-commerce sample, running presets, switching between bar/line/scatter/pie charts, choosing X/Y columns, and downloading CSV/JSON/Markdown;
   - multi-statement execution, `Ctrl+Enter`, error-line highlighting, history and favorites;
   - importing CSV + JSON files with quoted commas, escaped quotes, `NULL`, and UTF-8 names, then paginating 240 rows;
   - importing a binary SQLite database;
   - switching samples without leaking tables;
   - window-level drag-and-drop with overlay;
   - mobile viewport landing, sidebar drawer, and chart view;
   - booting the production bundle from a GitHub Pages-style subpath (`/querylab/`).

The CI workflow in `.github/workflows/ci.yml` runs the same checks on every pull request and push, and only deploys after the whole verification job succeeds.

## Project structure

```
querylab/
├─ .github/workflows/ci.yml     # CI + GitHub Pages deploy
├─ docs/screenshots/            # README screenshots
├─ e2e/                         # Playwright specs, fixtures, subpath server
├─ public/                      # favicon.svg, copied sql-wasm.wasm
├─ scripts/
│  ├─ copy-wasm.mjs             # copies sql.js WASM into public/ and dist/
│  └─ capture-screenshots.mjs   # refreshes docs/screenshots
├─ src/
│  ├─ components/               # Landing, TopBar, Sidebar, SqlEditor, ResultPanel, ChartView, …
│  ├─ data/samples.ts           # three built-in datasets + preset queries
│  ├─ hooks/                    # responsive width hook
│  ├─ lib/                      # parsers, type inference, SQL engine/client, chart data, exports, history
│  │  └─ __tests__/             # Vitest unit tests
│  ├─ worker/db.worker.ts       # SQLite WASM worker + RPC handler
│  ├─ App.tsx                   # application state & orchestration
│  └─ main.tsx
├─ index.html
├─ LICENSE                      # MIT
├─ README.md                    # English documentation (this file)
├─ README_zh.md                 # 中文说明
└─ vite.config.ts / tailwind.config.js / playwright.config.ts / …
```

## Screenshots

| Workbench — results table | Workbench — chart view |
| --- | --- |
| ![Results table](docs/screenshots/workbench-table.png) | ![Chart view](docs/screenshots/workbench-chart.png) |

| History & saved queries | Mobile |
| --- | --- |
| ![History drawer](docs/screenshots/history-drawer.png) | ![Mobile landing](docs/screenshots/landing-mobile.png) |

## Browser support & limitations

- Works in current Chrome, Edge, Firefox, and Safari with WebAssembly and ES module workers enabled.
- 100 MB per imported file (enforced before reading); each row-returning statement returns up to 50,000 rows, with a visible "truncated" note beyond that.
- SQL dialect is SQLite 3 as provided by `sql.js`. There is no persisted database: tables live in memory for the current tab and disappear on reload.
- It is a static single-page app, not a PWA: there is no service worker, so the page itself must be fetched from the host once before working offline from cache.
- Chart helpers intentionally simplify very large series (capping points and grouping small pie slices into "Other") so the UI stays responsive.

## Contributing

Issues and pull requests are welcome. Before opening a PR, please run `npm run verify` and keep new parsing, engine, export, or chart logic covered by Vitest tests. For UI changes, update the screenshots with `node scripts/capture-screenshots.mjs` if the visible layout changes.

## License

[MIT](LICENSE) © 2026 QueryLab contributors