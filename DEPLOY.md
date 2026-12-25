# KundliVed — Deployment status & owner steps

**Status (2026-12-07, audit round):**
- ✅ GitHub repo (public): https://github.com/SUFISIR/kundlived — full project pushed (site in `site/`, QA packs, docs).
- ✅ Cloudflare Pages project **kundlived** is connected to the repo and
  LIVE at **https://kundlived.pages.dev** — every push to `main`
  deploys automatically. Build settings: production branch `main`,
  no build command, build output directory `site`.
- ✅ CI: the `verify` workflow runs the full Node battery + e2e +
  oracle ladder, plus a `verify-api` job that boots the FastAPI
  service and runs `api/verify_api.py` (golden chart, Milan pairs and
  the 422/413/429 hardening checks).
- ✅ Response headers ship from `site/_headers`: `/js/*` and `/css/*`
  are `no-cache` (unhashed filenames), immutable caching only for
  `/lib/*`, `/icons/*`, `/*.wasm`; security headers (nosniff,
  referrer policy, permissions policy, frame protection, CSP) apply
  site-wide, with `/widget/embed/*` explicitly frameable.
- ✅ The API backend is LIVE on Render at
  **https://kundlived-api.onrender.com** and `KUNDLI_API_URL` in
  `site/js/app.js` already points at it. Since the Dec 2026 audit
  round, the cloud cross-check it powers is **strictly opt-in**
  (Advanced settings, default OFF): with the toggle off, no birth
  details leave the visitor's device at all.
- ⚠️ One owner action remains: **branch protection on `main`** is not
  enabled (GitHub Settings → Branches → Add rule: require the
  `verify` workflow checks before merging). Everything else deploys
  without owner steps.

## Repo layout for Cloudflare Pages

- Web root = `site/` (set as "Build output directory"; no build command).
- `qa/`, `engine-test/`, `docs/` are the project's open-source QA story — they are in the repo but are not served.
- ⚠️ Cloudflare Pages rejects any single file over 25 MB and fails the
  deployment silently (check-run only). CI guards this limit; never
  commit ephemeris kernels or other large binaries under `site/`.

## The API backend on Render (already deployed)

The site works fully without the API (it calculates in the visitor's
browser). The API is a stateless cross-check mirror: strict input
validation (HTTP 422 on malformed input), a 16 KB body cap, a per-IP
rate limit (HTTP 429) and a bounded ephemeris-lock wait (HTTP 503).
It stores nothing and runs with `--no-access-log`.

If the service ever needs recreating: https://render.com → **New** →
**Blueprint** → pick the **kundlived** repository → **Apply** (Render
reads `render.yaml` and creates the free `kundlived-api` service).
Note: the free service sleeps after ~15 minutes idle and takes
~30–60 seconds to wake; the audit note under the chart handles that
case and the on-device chart is always shown instantly regardless.

---

## Historical record — how the Pages project was first connected

Kept for the record; none of this is pending any more. Connecting the
Pages project to GitHub through the API originally failed with
Cloudflare error 8000011 because the Cloudflare Pages GitHub App was
not installed on the GitHub account SUFISIR. The owner installed it
from the Cloudflare dashboard (**Workers & Pages → kundlived →
Settings → Builds & deployments → Connect to Git → GitHub → Install &
Authorize**, production branch `main`, build output directory
`site`), after which pushes began deploying automatically.
