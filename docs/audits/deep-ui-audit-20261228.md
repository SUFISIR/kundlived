# KundliVed — deep UI audit and implementation brief
Date: 2026-12-28
Target branch: `redesign/deep-audit-fixes-2026-12-28`
Base: `fix/compact-footer-and-site-clutter-2026-12-28`

## Scope and guardrails

This is a presentation, information-architecture, accessibility and quality pass. Keep the existing Swiss Ephemeris/WASM calculation engine, astrology formulas, chart outputs, API contracts, saved-profile storage, privacy/consent logic, service worker, Cloudflare configuration, and generated data unchanged. Do not add features or replace the engine. Keep all existing useful pages and legal/methodology content reachable. Do not delete content just to reduce page length; use progressive disclosure and clearer grouping.

The desired product direction is a polished, compact, iPhone-first 2035 astrology product with the existing KundliVed cream/crimson/gold identity, a coherent dark theme, restrained 3D, and no paid services/assets/dependencies.

## Evidence from the current source and live homepage

- The live homepage currently renders a very long, multi-module calculator experience. The page source contains roughly 179 KB of HTML, 452 unique element IDs, and over 100 section headings. The calculation result area stacks core chart information and many advanced modules: Vargas, Shadbala, Ashtakavarga, KP, BNN, Lal Kitab, Jaimini, Varshaphal, Deep Sky, matching, daily tools, astrocartography, method and guides.
- The application already has five routed views (Calculator, Matching, Daily, Method, Astrocartography) and the JS router toggles `.tab-hidden`. Preserve this routing and every existing DOM hook.
- The primary navigation and drawer repeat destinations. The drawer also contains a five-group secondary tool index. On this branch the secondary index has been placed inside a native collapsed disclosure; retain it and verify keyboard/touch use.
- The mobile header previously wrapped the five view tabs even though the drawer provides the same navigation. On this branch the mobile header now uses the drawer as its navigation surface.
- Existing theme code supports Auto, Paper, Light and Dark. Existing 3D chart code is already lazy-loaded through vendored Three.js and has a 2D fallback for WebGL/reduced-motion. Do not replace it or load Three.js on the critical path.
- Generated content is a major part of the site: `tools/gen-pages/generate.mjs` writes roughly 9,840 static files from the site's own engine. The shared generated-page template was changed on the base branch to compact its footer and collapse secondary resources, but generated output has not yet been regenerated on this branch.
- The root page was inspected live. Other route families were enumerated from the repository; they still require browser-level route-by-route verification.

## Changes already made on this branch

1. `site/index.html`
   - Wrapped the long secondary tool index in native `<details>`, closed by default, while keeping the links in the DOM and available on demand.
   - Loads `css/polish-overrides.css`.
2. `site/css/polish-overrides.css`
   - Adds compact mobile header behaviour (drawer becomes the single mobile navigation surface).
   - Tightens hero/form spacing without removing form fields or privacy copy.
   - Adds consistent responsive table overflow and reduced-motion handling.
   - Styles the secondary tool disclosure.
3. Base branch already includes the compact homepage footer, collapsible secondary homepage footer resources, and compact generated-page footer template.

## Required remaining implementation — priority order

### P0 — Make the calculator results usable
- Keep the first result view focused on the essentials: birth chart, key placements, planetary positions and primary dasha summary.
- Group advanced result modules into clear, native, keyboard-accessible disclosures or an equivalent accessible accordion. Suggested groups: Advanced charts & strengths; Dosha & remedies; KP / BNN / Lal Kitab / Jaimini; Deep Sky & timelines; Matching; Daily tools; Method & learning.
- Preserve every existing section ID, data attribute, input ID, event hook, print/export hook and generated result container. Do not wrap or relocate elements if that breaks selectors. Test each module after disclosure is opened.
- Default advanced groups closed. Do not use `display:none` hacks to hide content or remove SEO/trust content. Keep content accessible and available to crawlers where applicable.
- Add a clear “Advanced analysis” entry point near the core chart and an obvious way to expand/collapse groups. Do not put dozens of controls in the first screen.

### P0 — Navigation and mobile
- Verify the five main views, drawer, hash/deep links, browser back/forward, and direct links from generated pages.
- Keep only one visible mobile navigation surface. Ensure the drawer has proper focus management, Escape-to-close, backdrop close, body scroll lock, correct `aria-expanded`, and focus return.
- Keep desktop navigation compact and non-wrapping. Avoid duplicate link collections; keep secondary resources in the drawer disclosure and compact footer.
- Ensure all controls meet 44×44 px touch target guidance, no horizontal page overflow at 320/360/390/430 px, and no clipped labels.

### P1 — Visual system and 2035 direction
- Apply one coherent spacing/type/radius/shadow system across calculator, matching, daily, astrocartography, method, guides, and generated pages.
- Make both light and dark themes intentional, not just inverted colours. Verify all four existing theme states and contrast.
- Use 3D only where it adds value to the actual chart; keep it optional, lazy-loaded, on-demand rendered, keyboard-operable, touch-friendly, and consistent with both themes. Respect reduced motion and retain 2D fallback.
- Remove decorative clutter, duplicate badges, repeated headings, redundant cards and oversized empty gaps. Do not remove meaningful chart data, sources, privacy, accuracy, licence or correction information.
- Keep typography readable on phones; avoid dense paragraphs and tiny metadata.

### P1 — Content and information architecture
- Audit every route family in the tree: main views, guides, daily/panchanga, rashifal, festivals/calendar, nakshatra, tithi, houses, compatibility, astrocartography, privacy, about, contact, accuracy/benchmark and Hindi/Marathi/Tamil routes.
- Remove duplicated navigation and repeated link clouds, not the actual pages.
- Check every internal link and anchor. Fix incorrect relative paths, dead anchors, placeholder labels, duplicated title/description, stale dates and empty/unfinished sections.
- Keep page-specific content genuinely useful. Do not generate thin doorway pages or copy identical SEO blocks across routes.
- Preserve canonical/hreflang, JSON-LD, sitemap and robots directives.

### P1 — Accessibility, performance, and reliability
- Run Playwright E2E on all five views and representative generated routes. Test keyboard-only, screen reader semantics, 200% zoom, reduced motion, and 320 px width.
- Run axe-core, Lighthouse mobile, link checker, HTML validation, console/network inspection and theme contrast checks.
- Check lazy loading, image dimensions, font loading, layout shift, expensive blur/3D work, and mobile memory/performance.
- Confirm cookie consent works, Google Analytics remains opt-in only, birth data stays local unless cloud cross-check is explicitly enabled, and saved profiles remain local.
- Do not change service-worker caching, API, server config, data files, or privacy semantics unless a proven defect is found and separately explained.

## Mandatory verification before calling this complete

1. Run `node tools/gen-pages/generate.mjs` from the repo root to propagate the shared footer template. Review the generated diff carefully; do not modify the generated calculation data or timestamps unnecessarily.
2. Run the documented test suites from `site/README.md`, `VERIFY.md`, `VERIFY-PHASE2.md`, `qa/README.md`, and `tools/gen-pages/README.md`. Run `cd site && node tests/verify-phaseC.mjs` after generation.
3. Run the browser E2E tests and verify a known golden chart against the pre-change baseline. Record exact commands and pass/fail counts.
4. Test desktop and mobile widths, all four themes, 3D and 2D, calculator, matching, daily, astrocartography, method, export/print, saved profiles, language switching, and direct deep links.
5. Confirm no changes to `site/js/kundli.js`, ephemeris/WASM assets, API files, calculation formulas, or generated astronomical JSON unless an independently proven bug required a separately reviewed fix.
6. Keep all work on this branch. Do not merge, push to `main`, trigger auto-merge workflows, or deploy. Report what is genuinely complete and what remains.

## Acceptance criteria

- First screen on an iPhone-sized viewport is compact and clearly prioritizes birth details and Generate.
- After generating, the user sees a readable core chart first; advanced material is grouped and closed until requested.
- No duplicate mobile navigation or long always-open secondary link lists.
- All existing features still work, including 3D/2D, matching, daily calculations, astrocartography, saved profiles, exports and language/theme switching.
- No regression in golden-chart tests, API contracts, privacy, accessibility, or generated page data.
- Generated page footers reflect the shared template change.
- No claim of completion without test evidence.
