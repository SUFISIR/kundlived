# Phase C — static page & API generation

`generate.mjs` computes KundliVed's static surface from the site's
**own engine modules** (`site/js/*`, via `lib.mjs`) and writes it into
`site/`:

| Family | Output | Count (Dec 2026) |
|---|---|---|
| Panchanga pages | `site/panchanga/<city>.html` — today + full month table, 26 cities + hub | 27 |
| Festival pages | `site/calendar/<year>.html`, named-festival pages, vrat tables, `.ics` | 47 |
| Rashifal pages | `site/rashifal/{weekly,monthly}/<sign>.html` + hubs | 27 |
| Reference pages | `site/nakshatra/*.html` (27 + hub), `site/tithi/*.html` (30 + hub) | 59 |
| Learn hub | `site/guides/index.html` | 1 |
| Static JSON API | `site/api/v1/panchanga/<city>/<date>.json` — rolling window today−2d … today+364d × 26 cities; `festivals-<year>.json`; `index.json` (conventions) | 9,545 |
| Sitemaps | 8 per-family sitemaps + `sitemap-index.xml` (flat `sitemap.xml` retired in SEO Round 2; robots.txt names the index only) | 7 |

Total site files after generation: **~9,840** of the Cloudflare
Pages free-tier limit of 20,000 per deployment. The generator counts
every file under `site/` and **fails above 19,000**.

Design rules (owner's standing orders):

- Every page carries real computed data unique to that page — no
  thin/duplicate doorway pages. Rashifal pages print the transit
  facts the text was built from; festival pages print the deciding
  rule; the API prints its conventions in `index.json`.
- Generation runs in GitHub Actions (`.github/workflows/
  generate-pages.yml`, weekly + on demand) and its output is
  **committed** — never inside the Cloudflare Pages build.
- `site/tests/verify-phaseC.mjs` samples the committed output
  against the live engine and crawls every sitemap URL; it runs in
  both workflows.

Run locally:

```sh
node tools/gen-pages/generate.mjs            # anchor = today (Asia/Kolkata)
KV_GEN_DATE=2026-12-07 node tools/gen-pages/generate.mjs  # override (legacy GEN_DATE also works)
cd site && node tests/verify-phaseC.mjs
```

The API window is rolling and its per-date files are immutable
(a given city+date never changes), so a weekly run only adds the new
week's files and prunes the ones that fell out of the window.
