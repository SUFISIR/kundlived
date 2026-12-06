# KundliVed — Deployment status & owner steps

**Status (2026-12-06):**
- ✅ GitHub repo (public): https://github.com/SUFISIR/kundlived — full project pushed (site in `site/`, QA packs, docs).
- ✅ Cloudflare Pages project **kundlived** created — address reserved: **kundlived.pages.dev**
- ⏳ First deployment is waiting on ONE owner action (below). No code problem: the site itself is verified (Phase 1 gate 58/58).

## Why an owner action is needed

Connecting the Pages project to GitHub through the API fails with
Cloudflare error 8000011 ("internal issue with your Cloudflare Pages Git
installation") — the **Cloudflare Pages GitHub App is not installed** on
the GitHub account SUFISIR. Only the account owner can install/authorise
a GitHub App; no API token or connector can do it. Automated direct
upload was also attempted and is not possible from here (the connector
cannot read local files, and its OAuth grant cannot mint API tokens).

## Option A — Connect Git (recommended; ~2 minutes, one time)

After this, every `git push` to the repo deploys the site automatically.

1. Open https://dash.cloudflare.com and log in (kumarrohtash0701@gmail.com).
2. In the left menu, open **Workers & Pages**, then click the project **kundlived**.
3. Open the **Settings** tab → **Builds & deployments** → **Connect to Git**
   (or use the "Connect to Git" prompt on the project's Deployments page).
4. Choose **GitHub** → **Install & Authorize** the Cloudflare Pages app on
   the GitHub account **SUFISIR**, giving it access to the **kundlived** repository.
5. Build settings: Production branch **main** · Build command **(leave empty)** ·
   Build output directory **site**.
6. Save. Cloudflare builds automatically; the site goes live at
   **https://kundlived.pages.dev**.

## Option B — Manual upload (works immediately, one-time)

1. Download the repo from https://github.com/SUFISIR/kundlived (Code → Download ZIP) and unzip.
2. https://dash.cloudflare.com → **Workers & Pages** → **kundlived** →
   **Create deployment** → **Upload assets**.
3. Drag in the **contents of the `site/` folder** (index.html, css, js, lib — not the folder itself).
4. **Deploy**. Site is live at **https://kundlived.pages.dev**.
   (Repeat this after future updates, or use Option A once and forget it.)

## Repo layout for Cloudflare Pages

- Web root = `site/` (set as "Build output directory"; no build command).
- `qa/`, `engine-test/`, `docs/` are the project's open-source QA story — they are in the repo but are not served.

## Optional: the live API backend on Render (owner step, ~3 minutes)

The site works fully without this (it calculates in the visitor's
browser). The API adds an independent cloud cross-check of every chart.
The repo already contains `render.yaml` and the `api/` service
(verified locally, 18/18 — see `api/VERIFY-API.md`).

1. Open https://render.com and **Sign in with GitHub** (account SUFISIR).
2. Click **New** → **Blueprint**.
3. Pick the **kundlived** repository and click **Apply**. Render reads
   `render.yaml` and creates the free `kundlived-api` web service.
4. Wait for the first deploy to finish (a few minutes). Your service
   address will look like `https://kundlived-api.onrender.com`.
5. Send that address back to Muse (or paste it yourself into
   `site/js/app.js` as the value of `KUNDLI_API_URL`, then commit/push).
   From then on, every chart is cross-checked against the cloud engine
   and the audit note under the chart shows the result.
   Note: the free service sleeps after ~15 minutes idle and takes
   ~30–60 seconds to wake; the audit note handles that case and the
   on-device chart is always shown instantly regardless.
