# KundliVed — SEO Ranking Audit + Action Plan

**Date:** 2026-12-07 · **Audited live:** https://kundlived.pages.dev (pages fetched raw over HTTP, not just code-read) · **Status:** READ-ONLY audit — no site code was changed. Fixes below are a prioritised list for the next build round.

---

## 1. Executive summary — where we actually stand

The honest picture in one paragraph: the site's **technical base is unusually good** (clean robots.txt, working sitemap family, canonical tags everywhere, valid JSON-LD on generated pages, real computed content in the raw HTML of even the app homepage, cookieless analytics already on). But the **crawlable HTML surface is small**: of the ~9,842 deployed files, **9,545 are JSON API files** — the sitemaps list only **~170 HTML URLs**. Ranking is a page-count × page-quality × authority game, and right now we bring ~170 pages to a fight where AstroSage brings millions. The single highest-leverage work is therefore: (1) fix the `.html` canonical/redirect mismatch, (2) convert part of the JSON-API file budget into **per-date HTML pages** for proven-demand queries, (3) get the owner to verify Search Console so we can see real indexation data, and (4) deepen the thin generated pages (festival/rashifal/nakshatra) with the data the engine already computes.

**No "#1 in a week" promise:** for a brand-new domain (a `pages.dev` subdomain with zero inherited authority), realistic growth is — first indexation of the 170 URLs within days–weeks of sitemap submission; long-tail festival/panchanga queries (low competition, exact-match data pages) can reach page 1–2 in **4–12 weeks**; competitive head terms ("kundli", "rashifal", "panchang") are a **6–18 month** climb that depends on content depth + genuine backlinks, not on any trick. Anyone promising faster is selling something.

---

## 2. Indexability & crawl — findings

### 2.1 What is correct (verified live)
- `robots.txt`: `User-agent: * / Allow: /` + both sitemap references. No accidental blocks. The JSON API is crawlable (fine — it's a data asset, and its `index.json` prints the conventions).
- Sitemap index + 5 child sitemaps all return 200 and are valid XML: app 11, panchanga 27, calendar 45, rashifal 27, learn 60 = **170 URLs**.
- No `noindex` anywhere sampled. Homepage has exactly **one H1**, a keyword-bearing `<title>` and a proper meta description.
- **The app homepage is NOT an empty SPA shell**: the raw HTML is 147 KB with ~61 KB of real text (hero, section copy, glossary, guides text) before any JS runs. Google can read the homepage's content without rendering. This is better than most calculator SPAs.

### 2.2 🔴 FINDING 1 — Every sitemap/canonical URL redirects (`.html` mismatch)
Cloudflare Pages 308-redirects every `.html` URL to its extensionless form (`/panchanga/delhi.html` → `/panchanga/delhi`), **but the sitemap `<loc>`s and every page's `<link rel="canonical">` still point at the `.html` version** — i.e. the declared canonical is itself a redirect. Google usually sorts this out, but it wastes crawl budget on 170 redirect hops, muddies canonical signals, and can delay indexation of a new site. **Fix (build round, small):** in the page generator + the hand-written guides + hubs, emit extensionless URLs in canonicals, sitemap locs, OG URLs and internal links (the extensionless URL serves the same file with 200). One inconsistency already exists: `/panchanga/` hub canonicalises to `/panchanga/` while its children use `.html` — one style must win (extensionless).

### 2.3 🟡 FINDING 2 — Duplicate sitemap listing
`sitemap.xml` is a full 170-URL urlset **and** `sitemap-index.xml` lists the same 170 via children; robots.txt references both. Harmless, but redundant. **Fix:** keep only the index + children (drop the flat `sitemap.xml` or make it a redirect-free stub), reference just the index in robots.txt.

### 2.4 🟡 FINDING 3 — The app itself is one URL
Kundli / Matching / Daily / Astrocartography are views inside `/`. Search engines cannot rank "kundli matching" or "free kundli maker" against a dedicated page because none exists — only the homepage (titled for "birth chart") competes, plus static hubs that link in. **Fix (build round):** add 2–3 static, content-real landing pages — `/kundli-matching` (Gun Milan explainer + how the 36 points work + CTA into the Matching view) and `/free-kundli` (what the calculator computes, conventions, CTA) — written from the site's own verified content, in the sitemap, interlinked from guides and hubs. (Do NOT fake separate app URLs with hash routes — crawlers ignore fragments.)

### 2.5 🟡 FINDING 4 — No hreflang; generated pages are English-only
The app UI is EN/HI/MR/TA client-side, but there are **no hreflang tags anywhere** and the ~170 static pages exist only in English. The research report's demand data says a single incumbent **Marathi daily-horoscope page family draws ~128k visits/month**. Language versions of *static* pages are a Phase-D-known trade-off: each full language copy costs files (see §5 budget math). **Fix path:** start with ONE proven family in ONE language (Marathi rashifal + panchanga hubs, ~40–60 pages) with proper `hreflang` pairs, measure, then expand — do not bulk-translate everything.

### 2.6 Minor
- `site/tests/browser-check.html` is deployed publicly (308 → serves). It's a test page; exclude it from the deploy output or `noindex` it — low risk, untidy.
- Internal linking: generated pages carry 7–10 internal links (good), the calendar year hub 30 (good), **but the hand-written guides carry only ~1 internal link each** — they neither pass authority to the calculator nor get linked contextually from generated pages. Fix with a standard "related" footer block (calculator CTA + 3 related guides/pages) on every guide.

---

## 3. Structured data — findings

| Page | JSON-LD present | Verdict |
|---|---|---|
| Homepage (app) | `WebApplication` (name, applicationCategory, operatingSystem, offers price 0 — all valid) + `FAQPage` (4 Q&A) | ✅ Good. Gap: no `WebSite` node with `potentialAction`/SearchAction (minor), FAQ is only 4 questions — could grow to 6–8 real questions users ask (free? data stored? which ayanamsa?) |
| Festival pages | `WebPage` + `BreadcrumbList` + **`Event`** (name, startDate, location=Place "India", eventStatus) | ✅ Valid. Gaps: Event has **no `description`**; no `FAQPage` (festival pages are the most FAQ-shaped content we own — "Diwali kab hai 2026?", "Lakshmi Puja muhurta kya hai?"); no link to the **2027 edition** of the same festival in the structured data or body (check body links too) |
| Panchanga city pages | `WebPage` + `BreadcrumbList` | ✅ Valid. Gap: no FAQ ("Rahu Kaal today in Delhi?" is a real query family) |
| Rashifal pages | `WebPage` + `BreadcrumbList` | ✅ Valid. Gap: titles/descriptions use **ISO dates** (`2026-12-07 to 2026-12-13`) — humans search "Aries weekly rashifal **December 2026**" / "saptahik rashifal". Fix the date format in `<title>`, meta description and H1 to natural language. |
| Nakshatra / Tithi pages | `WebPage` + `BreadcrumbList` | ✅ Valid, but pages are **thin (179 / 161 words)** — see §4 |
| Hand-written guides (10) | **NONE** — no JSON-LD, **no OG tags at all** | 🔴 Inconsistent with generated pages. Add `Article` (or `HowTo` for the 5-step chart-reading guide) + the same OG/Twitter block the generator emits. Cheap, one template change. |

No JSON-LD *errors* were found in sampled pages — everything present parses and uses valid types. The gaps are omissions, not breakage.

---

## 4. Content depth per page family (fetched word counts)

| Family | Words/page (sampled) | Assessment |
|---|---|---|
| Calendar year hub | ~814 | Healthy |
| Ekadashi list page | ~550 | Healthy |
| City panchanga | ~477 | Acceptable — data-dense (tithi/nakshatra/sunrise/Rahu Kaal + full month grid). Add a short FAQ block + "tomorrow" link |
| Guides | 325–1,282 | Healthy text; missing OG/JSON-LD + internal links (§2.6, §3) |
| Rashifal weekly/monthly | 250–311 | **Thin + ISO-date titles.** Add: the week's dated ingress list (already computed), Moon sign-change dates, and a "lucky dates are NOT promised" honesty line is already the house style — depth must come from *more transit facts*, which the engine has |
| Festival pages | ~224 | **Thin vs incumbents** (their Diwali pages run 1,500+ words with muhurta tables). We can honestly add: tithi start/end timings, Pradosh/muhurta window (computed), vrat/parana timings where the rule is standard, a 4–6 question FAQ, and 2026↔2027 cross-links — all from engine data, no copied text |
| Nakshatra pages | ~179 | **Thin.** Add: pada table is there; add famous natives? NO — unverifiable. Add: the nakshatra's dasha-period meaning from the site's own dasha content, "find your nakshatra" calculator CTA, Moon-transit dates already computed — expand that section |
| Tithi pages | ~161 | **Thin.** Add: the tithi's festivals list (cross-link from festival data — already computed), next-12-months occurrence dates |

Depth rule (from the research report, still binding): every page must carry **genuinely different computed data** — that's our defence under Google's scaled-content policy. Deepening with engine data complies; padding with generic prose does not.

---

## 5. The file-budget math (why Phase C's shape limits ranking)

- Deployed files: **~9,842** of Cloudflare Pages' **20,000** free-tier limit → ~10,150 free.
- Of those, the **JSON API is 9,545 files** (26 cities × 367 days). HTML pages: only ~170.
- **Trade-off decision for the next round:** shrink the API's rolling window from 367 → ~97 days (still a useful API) → frees **~7,000 files**. Spend them on:
  - **Per-date panchanga HTML** for the top 10 cities × rolling 365 days = 3,650 pages ("panchang on <date> in <city>", "rahu kaal <date> <city>") — with `noindex` + archive compression for dates older than ~13 months, per the research report's policy line.
  - **Marathi rashifal + panchanga hubs** (~60 pages) as the first language expansion (§2.5).
  - Keep ~3,000 files of headroom — never run the deploy at the ceiling.

---

## 6. Performance / Core Web Vitals — what could be measured here

No Chromium/Lighthouse binary exists in this sandbox, so **no fresh lab CWV scores are claimed**. (An earlier round measured local Lighthouse Performance 90 / Accessibility 100 on the app — a local figure, not field data.) Payload proxies, fetched live:

| Asset | Size | Note |
|---|---|---|
| Homepage HTML | 147 KB (raw) | Large but content-rich; TTFB from this sandbox (~1.2 s) is tunnel-inflated and NOT representative of Cloudflare edge |
| CSS (3 files) | 83 KB raw / ~21 KB gzip | Render-blocking but small; fine |
| `js/app.js` | 306 KB raw / ~89 KB gzip | Module entry; the module graph totals ~1.1 MB in repo — per-load subset is what matters; worth a bundle audit in the WASM-diet work (Phase E) |
| Swiss Ephemeris | WASM 562 KB + data 1.93 MB, **preloaded** on the homepage | The preload makes the *calculator* fast but costs ~2.5 MB on first paint for every visitor, including those who only came to read. Consider: preload only after first interaction / on the Kundli view, keep instant-load for returning PWA users via the service worker |

Real CWV truth will come from **Search Console's Core Web Vitals report** (field data) once the owner verifies (§7) — that, not any lab number, is what Google ranks on.

---

## 7. OWNER ACTIONS — Search Console & Bing (sirf owner kar sakta hai)

> ### 📱 Google Search Console — iPhone se, step-by-step (Roman Hinglish)
>
> 1. iPhone par **Safari/Chrome** kholo aur jao: **search.google.com/search-console**
> 2. Apne **Google account** (Gmail) se sign in karo.
> 3. Upar-left mein property wala dropdown kholo → **"Add property"** dabao.
> 4. Do box aayenge — **"URL prefix"** wala box chuno (Domain wala NAHI, kyunki pages.dev domain hamara apna nahi hai). Box mein bilkul ye likho: `https://kundlived.pages.dev/` → **Continue**.
> 5. Ab **verification** ke tareeqe dikhenge. Sabse aasan: **"HTML tag"** wala tareeka kholo — ek `<meta name="google-site-verification" content="...">` line milegi. **Poora content="..." wala code mujhe bhej do** (chat mein paste kar do) — main use site mein laga kar deploy kar dunga, phir tum wapas aakar **"Verify"** dabana. *(Dusra tareeka "HTML file" hai — ek file download hogi; woh file bhi mujhe bhej sakte ho, main site ke root mein rakh dunga.)*
> 6. Verify ho jaye to left menu mein **"Sitemaps"** kholo aur ye do line ek-ek karke submit karo: `sitemap-index.xml` aur `sitemap.xml` → dono par **Success** dikhna chahiye.
> 7. Bas! Baaki data (kaun se page index hue, kis search se log aaye) 2–7 din mein aana shuru hoga. Mujhe bas itna bata dena ki verify ho gaya — phir main har hafte us data ke hisaab se kaam karunga. **Password kabhi mat bhejna** — sirf woh meta-tag wali line ya file bhejni hai, usse koi account access nahi milta.
>
> **Bing Webmaster** (5 minute, baad mein kabhi bhi): bing.com/webmasters → Google account se sign in → **"Import from Google Search Console"** — ek click mein site + sitemaps Bing mein aa jayenge, alag verification nahi chahiye.

**What we can prepare in advance (build round):** the verification meta tag or HTML file ships in one deploy as soon as the owner sends the code; an IndexNow key file (below) in the same round.

---

## 8. Off-page — legitimate only

- **IndexNow (Bing/Yandex/Naver/Seznam):** fully supported on our static host — host a `<key>.txt` file at the site root (key = the file's only content) and POST changed URLs to `https://api.indexnow.org/indexnow` after each weekly generation run. The generation workflow can do this automatically (submit only changed URLs, ≤10,000/request). **Google does not participate** — this speeds Bing-family discovery only. Effort: small; do it in the same round as the canonical fix.
- **Real avenues:** the site's own YouTube channel (Inside It Works) descriptions → relevant guide links; the owner's existing social accounts announcing the festival calendar each month; answering questions on Quora/Reddit (r/vedicastrology etc.) *where genuinely helpful* with a link only when it answers the question; listing on legitimate tool directories (GoodFinds is the owner's own — add KundliVed there); GitHub repo README already public — add the site link + topics if missing (repo is a real, citable source for the open-source angle).
- **What NOT to do:** no bought links, no link exchanges, no PBNs, no comment/forum spam, no keyword-stuffed fake profiles, no auto-generated "reviews". For a trust-branded site ("every number verifiable"), one spam penalty would destroy the exact thing the brand sells.

---

## 9. Keyword reality — what we can honestly win, mapped to pages

Demand anchors (Ahrefs teardown of incumbents, from the Dec 6 research report — directional, not our own data yet):

| Query family | Demand signal | Our page today | Gap / action |
|---|---|---|---|
| Daily/weekly/monthly **rashifal** by sign | Biggest cluster — ~3–4.5M visits/mo across AstroSage | Weekly + monthly × 12 signs ✅ | No **daily** rashifal pages; ISO-date titles; thin text. Add daily sign pages (rolling, from the JSON budget freed in §5) + natural-language dates |
| **Today's panchang / Rahu Kaal** by city | ~169k/mo | 26 city pages (today + month) ✅ | No **per-date** pages; only 26 cities. Per-date HTML (§5) + more cities as budget allows |
| **Festival dates** ("diwali 2026 date", "ekadashi kab hai") | Seasonal spikes, searched months ahead | 2026 + 2027 festival + vrat pages ✅ | Thin pages (§4); add FAQ + timings + 2028 pages next Diwali cycle — publish next year's festivals EARLY (already doing 2027 ✅) |
| **Kundli matching** (gun milan) | ~389k/mo | App only (one URL) | Static landing page (§2.4) |
| **Free kundli / birth chart** | ~267k/mo | Homepage only | Static landing page (§2.4); homepage title already targets it |
| **Marathi rashifal** ("rasi palan", "saptahik bhavishyakathana") | ~128k/mo for ONE incumbent Marathi family | ❌ Nothing | First language expansion (§2.5) — transliterated Marathi terms ARE the keywords |
| **Nakshatra finder / nakshatra pages** | Evergreen, thin competition | 27 pages ✅ | Thin (§4) — deepen + a "find your nakshatra by date" static explainer → app CTA |
| **Baby names by nakshatra** | Prokerala's flagship (94,309 names) | App-side starter set (186 names), **no static pages** | Static "names for <syllable/nakshatra>" pages as the name set grows — do NOT fake scale |
| **Eclipse dates/visibility** | Few/year, huge spikes, thin competition | App eclipse finder only | One static page per eclipse (2026–27 events) with India visibility + natal-hit CTA — high value, tiny file cost |
| Sade Sati | Evergreen explainer demand | Guide ✅ (1,282-word accuracy page + sade-sati guide) | Guide lacks OG/JSON-LD (§3); add a Sade Sati *calculator* landing explainer |

---

## 10. The plan, ranked (impact × effort)

### (a) Next build round — code fixes
1. **Extensionless canonicals + sitemap locs + internal links** (§2.2) — highest impact per hour; fixes every URL at once.
2. **Guides template parity**: OG/Twitter + `Article`/`HowTo` JSON-LD + related-links footer on all 10 guides (§3, §2.6).
3. **Rashifal title/date format** → natural language ("7–13 December 2026") in title/meta/H1 (§3).
4. **Festival page deepening**: tithi timings, muhurta window, parana, 4–6 Q FAQ + `FAQPage` JSON-LD, 2026↔2027 cross-links (§4).
5. **Static landing pages**: `/kundli-matching` + `/free-kundli` (§2.4).
6. **File-budget rebalance**: API window 367→97 days; launch **per-date panchanga HTML** (top 10 cities × 365) with the archive/noindex policy (§5).
7. **IndexNow key file + workflow submission** on generation runs (§8).
8. **Eclipse static pages** for 2026–27 (§9) + **daily rashifal pages** if the budget freed in #6 allows.
9. WASM preload deferral (interaction-triggered) — CWV help for read-only visitors (§6).
10. Remove/noindex `tests/browser-check.html` from deploy; drop the duplicate flat sitemap (§2.3, §2.6).

### (b) Owner actions (only the owner can)
1. **Google Search Console verify + sitemap submit** — the §7 guide (needs the meta code or file from him; ~10 minutes on his iPhone).
2. **Bing Webmaster import** from Search Console (one click after #1).
3. *(Optional, bigger decision)* A **custom domain** (e.g. kundlived.com) — a `pages.dev` subdomain can rank, but a real domain builds a portable brand asset and unlocks DNS verification; Cloudflare Registrar is the cheap route. His call, his purchase — flag, don't push.

### (c) Ongoing / weekly habits (agent-run, owner-approved)
1. Weekly generation run already refreshes data — add: submit changed URLs via IndexNow + check Search Console indexation **by template** (which family is indexing, which isn't) and report in Roman Hinglish.
2. Monthly: one new/enriched guide or festival-depth pass, aimed at the queries Search Console shows impressions-but-low-CTR for (that's free keyword research from Google itself).
3. Monthly festival post from the owner's social accounts linking the calendar pages (real referral traffic + real links).
4. Never buy links or spam — §8's NOT list is permanent.

---

*Evidence base: live fetches of the homepage, robots.txt, all 6 sitemaps, 12 sampled pages across all families (2026-12-07); the Dec 6 mega-expansion research report's demand teardown; IndexNow protocol documentation. Sandbox limits: no Chromium → no fresh Lighthouse/CWV lab scores; TTFB figures from this sandbox are tunnel-inflated and were not used as evidence.*

---

## 11. Round 2 implementation (2026-12-09, owner: "Fix everything and implement round 2")

Implemented on top of the GA round (commit `c68e179`); baseline battery
on that commit was 37/37 suites, 4,484 checks, benchmark 103/103,
golden + benchmark hashes frozen. Everything below ships through the
generator (`tools/gen-pages/generate.mjs`) — no generated file was
hand-edited.

### 11.1 Daily rashifal — evergreen only (owner-adjusted design)

The original Round 2 sketch had rolling today-pages PLUS dated
archives. The owner adjusted the design on Dec 9 following Claude's
external review (scaled-content / "crawled, not indexed" risk on a
young host): **one evergreen URL per sign, updated in place, no dated
archive pages at all.** Shipped exactly so:

- `/rashifal/daily/<sign>/` ×12 (EN) + `/hi/rashifal/daily/<sign>/` ×12
  (Hindi) + EN/HI hubs — the complete daily family for this round.
- Every page leads with the day's **computed transit facts**: the
  Moon's sign, nakshatra and pada at 00:00 IST, its ingress time if it
  changes sign that day, Saturn/Jupiter/Rahu/Ketu signs and houses
  from the reader's Moon sign, any other graha ingress that day with
  its IST time, and Delhi's tithi, sunrise/sunset, Rahu Kaal and
  Abhijit windows. The interpretive text is assembled by the new
  `dailyRashifal` (site/js/rashifal-period.js) from those same facts —
  the slow-graha themes are the weekly/monthly classical tables; the
  Hindi themes are faithful translations of them.
- FAQ + `FAQPage` schema on every page (EN + HI), sign↔sign strips,
  daily↔weekly↔monthly cross-links, hreflang EN↔HI pairs.
- Sitemap: only the evergreen URLs are listed (in
  `sitemap-rashifal.xml`); they are the **only** URLs on the site
  carrying a `<lastmod>` — bumped to the generation date because their
  content genuinely changes daily. No other page gained a lastmod.
- **Zero dated daily-rashifal archive URLs exist** — none generated,
  none in any sitemap (verified by the sitemap set-diff, §11.6).

### 11.2 Dosha Checker + Sade Sati Calculator landings

- `/dosha-checker/` + `/dosha-checker/manglik-dosha/` +
  `/dosha-checker/kaal-sarp-dosha/`: rules taken verbatim from the
  app's own checks (site/js/features.js) — Mars in houses 1, 2, 4, 7,
  8, 12 from Lagna/Moon/Venus with the classical cancellations
  (own/exalted sign, Jupiter's signs, Jupiter's aspect, Cancer/
  Capricorn Lagna 7th-house exceptions); Kaal Sarp as the seven
  grahas' side of the Rahu–Ketu axis, 12 types by Rahu's house, with
  the scheme's later provenance printed honestly; Pitra Dosha defined
  openly (Sun/Moon with Rahu/Ketu). FAQ + schema on all three; CTAs
  run the check in the free calculator.
- `/sade-sati-calculator/`: prints today's computed state — Saturn's
  current sign with its ingress and exit dates, and the Moon signs in
  the rising/peak/setting phases and both Dhaiya windows today — then
  routes date-of-birth → the app's Deep Sky timeline. Cross-linked
  both ways with `/sade-sati-2026-2027/`.

### 11.3 Grahan (eclipse) pages

`/grahan/` hub + one page per 2026–27 event (9). Facts per event, all
computed: IST instant of maximum, the eclipsed body's sidereal sign +
nakshatra + pada at maximum, Saros series, umbral/penumbral magnitude
(lunar) or the point of greatest eclipse (solar), and the eclipsed
body's altitude over Delhi at maximum. The India-visibility sentence
is derived only from that altitude (e.g. the 3 Mar 2026 total lunar
eclipse: Moon −16.0° at maximum in Delhi — maximum not visible from
India; the page says exactly that). The panchang hub's eclipse table
now links each event page.

### 11.4 Internal linking + FAQ deepening

- Weekly/monthly rashifal sign pages: 12-sign cross-link strip,
  daily + other-period links, 4-question FAQ + `FAQPage` schema,
  custom Related block (the audit's "~150 words, zero cross-links, no
  FAQ" finding is closed). Hubs link the daily family.
- Festival pages: custom Related block (year calendar, panchang hub,
  grahan hub, calculator). Tithi pages: prev/next tithi + panchang +
  calendar Related block. Nakshatra/rashi pages already carried rich
  Related blocks and were left as they were.
- `/free-kundli/` and `/kundli-matching/`: FAQ 3 → 7 questions each
  (schema parity kept — same arrays feed body and JSON-LD), custom
  Related blocks, and in-body "go deeper" links (the matching page
  previously had effectively one internal link out).

### 11.5 Sitemap hygiene

- **Flat `sitemap.xml` retired**: file deleted, generator no longer
  writes it, `robots.txt` names only `sitemap-index.xml`. The four
  suites that read it (`verify-seo`, `verify-phaseB`, `verify-combined`,
  `verify-phaseC`) plus the e2e check now read the family union /
  `sitemap-learn.xml`; `verify-seo` additionally asserts the flat file
  is absent.
- **Duplicate `/free-kundli-no-signup/` fixed at the root**: the page
  was being generated twice in the generator (a shadowed §6d block
  whose output the later §6f block overwrote). The shadowed block is
  removed; the sitemap builder also Set-dedupes every family as a
  standing guard. The URL now appears exactly once (sitemap-daily).
- **Guides de-duplicated**: the 16 guide URLs were listed in both
  `sitemap-app.xml` and `sitemap-learn.xml`; the kept-set derivation
  now excludes `/guides/*` (learn owns them via the directory), and
  the "kept" source itself switched from the retired flat file to the
  previous `sitemap-app.xml`.
- **Coverage preserved by construction**: the `/daily/` hub + dated
  archives (previously listed ONLY in the flat file) joined the daily
  family; any generated URL no family claims is swept into
  `sitemap-seo.xml` with a build-log line (this round: the 12
  `/rashi/<sign>/` pages + the rashi hub, which had only ever been in
  the flat file). `/` and `/hi/` are guaranteed a family.
- **`/share/*` decision (deliberate)**: share pages stay OUT of all
  sitemaps. They are per-chart user artefacts (144 files), already
  served with `noindex, follow`; listing them would invite indexing
  of near-duplicate chart snapshots. Recorded here so the absence is
  a decision, not an oversight.

### 11.6 The /daily/ freeze — root cause found and fixed

The repo snapshot's `/daily/` stopped at 2026-12-06 because the
scheduled `generate-pages` workflow **failed on Dec 8 and Dec 9**:
`verify-phaseF` counts exactly 29 dated archive pages, but the
generator only ever ADDED a day's directory and never pruned, so the
count grew by one per run and the workflow's verify step failed
before committing. Fix: the generator now prunes `site/daily/<date>`
directories outside the current 29-day window on every run — the
count invariant holds by construction and the daily workflow is
self-healing from this round on.

### 11.7 Verification

- Sitemap set-diff vs the pre-round union (383 URLs): **lost** only
  `/daily/2026-11-08/` + `/daily/2026-11-09/` (the two oldest archives
  rolling out of the 29-day window — by design); **gained** 42 (the 40
  new pages + the Dec 7/8 archive days that enter the window now that
  generation is unblocked). Final union: **423 URLs** across 8 family
  sitemaps.
- Data-diff gate: visible-text changes on existing pages are only the
  intended ones (related blocks, FAQ, cross-links) plus the normal
  regeneration roll-forward; JSON/ICS changes only from the API
  window roll. Golden hash + benchmark file byte-identical.
- Battery: 37/37 suites, 4,488 checks passed / 0 failed (baseline
  4,484; +2 verify-seo, +2 verify-phaseC from the sitemap rework),
  benchmark 103/103. Site files 11,141 (guard 19,000).

### 11.8 Keyword targets this round serves

Daily rashifal per sign EN ("aries daily rashifal") + Hindi ("आज का
मेष राशिफल" class); "sade sati calculator"; "manglik dosha check" /
"kaal sarp dosha calculator"; grahan queries ("chandra grahan 2026",
"surya grahan 2027 date"); long-tail FAQ intent on free kundli and
kundli matching. Expectations unchanged from the Round 2 audit:
long-tails can reach page 1–2 in ~4–12 weeks; head terms are a
6–18-month climb; no position is promised by a date.

## 12. SEO Round 3 — benchmark flagship, calculators, 2027 cluster, Marathi pilot (2026-12-09)

Owner approved the full Round 3 list ("Do all", 2026-12-09) built from
the three external reviews (Gemini / ChatGPT / Claude, saved verbatim in
the research notes). A1 (custom domain) was explicitly excluded by the
owner — declined twice; nothing in this round depends on it.

### 12.1 Shipped (sections B–E of the approval list)

- **B1 Homepage retargeting.** Title + H1 are now "Free Kundli (Janam
  Kundli) Online" (EN shell, HI shell and the hi/mr/ta UI strings).
  Decision recorded: the **homepage owns the "kundli" head query** (the
  form is there); /free-kundli/ supports with the full-feature rundown
  instead of competing for the same intent.
- **B2 Benchmark flagship.** `/accuracy-benchmark/` publishes all 103
  cases (inputs, expected Lagna/grahas, per-case max diff, result) with
  a downloadable dataset (JSON + CSV, Dataset schema, versioned 1.0.0)
  and the honesty split: agreement with PyJHora 5.0.6 ≠ absolute
  accuracy. Methodology subpages: `/methodology/ayanamsa-comparison/`,
  `/methodology/timezone-accuracy/`, `/methodology/ephemeris-validation/`.
- **B3 Difference magnet.** `/why-kundli-differs/` — the comprehensive
  article (ayanamsa, nodes, houses, place precision, historical TZ, DST,
  rounding, sunrise, dasha settings, each sized) plus a working
  difference-checker tool. Competitors are "different convention", never
  "wrong"; corrections invited via the public report channel.
- **B4 Calculators.** Eight single-purpose landings, each with a working
  on-device tool running the site's own exported engine functions:
  Vimshottari dasha, Navamsa/D9, Shadbala (computeAdvanced), Ashtakavarga
  (computeAdvanced; SAV total printed, 337), Nakshatra, Moon sign, Lagna,
  and Gun Milan (the site's own `gunMilan()` on two charts).
- **B5 2027 cluster.** `/panchang-2027/` (25 Ekadashi, Purnima, Amavasya,
  2027 grahan links), `/vivah-muhurat-2027/` (full-year Delhi scan with
  the declared marriage rule-set: 284 of 364 days pass the
  chart-independent filters; personal filters reserved for the app).
  Griha pravesh: **no dates published** — the scanner has no declared
  rule-set for it; the hub says so plainly (standing honesty rule).
- **C1/C2 Content.** 11 new guides (janam kundli, lagna vs rashi, D10,
  ayanamsa systems, sunrise conventions, amanta vs purnimanta, why
  festival dates differ, birth-time uncertainty, historical Indian time,
  birth-data privacy/DPDP, and a full Hindi guide "kundli kaise dekhe")
  plus the 12-houses reference (`/houses/` + 12 pages) and
  `/ayanamsa-by-year/` (Lahiri 1900–2100 + CSV, Dataset schema).
- **C3 Hindi + Marathi pilot.** Hindi: natural Devanagari titles on the
  HI shell, Hindi guide, Hindi resource links on /hi/. Marathi pilot:
  `/mr/rashifal/daily/` hub + 12 evergreen sign pages (lang="mr",
  Marathi facts assembled from the same computed transits, reciprocal
  en/hi/mr hreflang; the EN/HI daily pages now declare the mr alternate
  too). Tamil: not started — pilot first, per the list.
- **C4 Privacy angle.** `/show-your-math/` (WASM architecture + the
  two-minute network-inspector proof + the opt-in cross-check exception
  stated plainly) and the birth-data-privacy guide (competitor policies
  as public documents, DPDP Act summary, five-point check).
- **D1 Internal links.** Generated-page footer (template) now links
  /free-kundli/, /kundli-matching/, /hi/, /panchang-today/ and
  /calendar/ on every generated page; the app-shell footer gained the
  same five. City siloing: every /panchang-today/<city>/ page now also
  links the festival calendar, the free kundli and kundli matching.
- **D2 Trust layer.** /about/ extended: editorial policy (facts /
  tradition / methodology labelling), corrections policy, and a People
  section — author Rohtash Beniwal (no credential claimed), and the
  honest line that there is **no outside classical reviewer at this
  time**. Person + Organization schema with sameAs (GitHub) added.
- **D3 Authority assets.** The embeddable widget and free JSON API
  already exist (/widget/, /developers/); outreach drafts (Show HN,
  r/privacy, data-journalism pitch, PyJHora community note, widget
  partner note) are written and saved in the research notes —
  **ready for the owner; nothing was sent or posted**.
- **D4 Bing Webmaster Tools.** Prepared (the homepage head carries the
  verification placeholder comment). Completing the GSC import needs
  the owner's Microsoft sign-in — owner-step, noted in the round report.

### 12.2 Technical verification (section E)

- **E1 Trailing slash:** full-tree audit of 16,160 internal absolute
  links across 623 HTML files — **0 violations** (directory pages are
  linked only in trailing-slash form; .html-form links: none; guides
  keep their correct file-backed extensionless form).
- **E2 Rendering/speed:** the engine payload already loads lazily (idle
  prefetch only; the worker fetches on first interaction — verified in
  the shell source and by the e2e suite's zero-page-error run). The
  verify-seo priority-route gate fetches the priority routes over HTTP
  and confirms real static HTML with correct head elements. PageSpeed
  Insights lab run + Search Console "View tested page" remain
  owner-side confirmations (no API surface for them in the read-only
  connectors).
- **E3 lastmod discipline:** unchanged from Round 2 — only the
  evergreen daily rashifal pages (now EN+HI+MR) carry lastmod, bumped
  only because their content genuinely changes daily.
- **E4 Claims audit:** the homepage ayanamsa line is now scoped ("Major
  consumer web kundli sites… in our testing, none of them shows you the
  comparison side by side" — EN + HI + MR + TA strings), and the
  kundli-without-ads FAQ no longer says birth details "never leave your
  device at all" — it states the opt-in cross-check exception. The
  owner-chosen visible line on that page ("birth details stay on your
  device") is unchanged.
- **E5 File budget:** 11,198 files total (Pages limit 20,000; guard
  19,000), of which 10,256 are JSON — dominated by the rolling
  /api/v1 panchanga window (bounded by design: a fixed rolling window,
  not growing) and the places shards. No payload combining done: the
  static-API contract is per-file, and the binding constraint (file
  count) has 8,802 files of headroom. The Marathi pilot cost 13 files.
- **E6:** no llms.txt created (confirmed absent); FAQ/WebApplication
  schema kept for semantics only.
- **E7 Preview noindex:** Cloudflare Pages serves preview/branch
  deployments with X-Robots-Tag: noindex by platform default; the
  _headers file sets no conflicting robots header. (Post-deploy spot
  check of a preview URL is listed in the round report.)
- **E8 Rashifal scaling:** unchanged — evergreen one-URL-per-sign in
  EN, HI and now MR; no dated archives.

### 12.3 Verification numbers

- Battery: 37/37 suites, **0 failed** (same suite-sum method as the
  Round 3 baseline: 4,360 counted checks; benchmark **103/103**;
  e2e **295/295**).
- Golden chart hash `5d6deceb…a08fe301f4fa0c6b80ac66a` and benchmark
  results hash `c97996ae…e859e639234d35` — byte-identical before/after.
- Data-diff gate: sitemap union 423 → **477 URLs** (+54 = 43 generated
  pages + 11 guides; nothing lost). Visible-text changes on existing
  pages = the intended Round 3 changes (footer links, city related
  blocks, About extension, homepage retargeting, claims-audit wording)
  + the normal daily regeneration roll-forward.
- Site files 11,141 → 11,198 (guard 19,000).
