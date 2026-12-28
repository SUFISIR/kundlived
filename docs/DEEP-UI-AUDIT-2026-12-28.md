# KundliVed — Deep UI and footer audit (2026-12-28)

## Scope and guardrails

This branch is based on `fix/compact-footer-and-site-clutter-2026-12-28`, so it includes the earlier compact-footer work. All changes are isolated from `main`. The astrology calculation engine, worker protocol, ephemeris/WASM files, API, saved-profile storage format, analytics consent logic, and chart calculation code have not been edited.

## Findings from the live site and repository

1. **The desktop hero layout was being actively disabled.** The homepage contains an `.orrery-stage` and celestial-orbit markup, but the final redesign block in `site/css/styles.css` forced `.hero` into one column and hid `.orrery-stage` with `display:none !important`. This contradicted the intended desktop split layout and removed a major designed visual.
2. **The whole site container was constrained to 49rem.** That made the desktop product feel like a narrow mobile page. The hero and container needed responsive desktop/tablet/mobile widths.
3. **The mobile drawer repeated guide navigation.** It had a standalone Guides row plus a separate Library / Guides group with multiple guide links. The standalone duplicate has been removed; “All guides” now sits inside the grouped guide index, which is collapsed until opened.
4. **The live homepage footer was a sitemap.** It included a long tail of product, content, social, API and SEO-targeted links, repeating navigation and trust destinations.
5. **Generated content pages had stale footer output.** The live About/Method pages showed the older long footer. The source generator had already been changed in the earlier footer branch, but generated static pages had not yet been rebuilt.
6. **Generated content pages also showed related-link blocks in the page flow.** The current generator source limits these to three links and renders them inside a closed native `details` disclosure; regeneration is required to update the static output.
7. **The homepage repeated a privacy/SEO strip immediately above the footer.** Its privacy reassurance duplicated the hero and Privacy page; the duplicate strip has been removed.
8. **The 3D chart implementation already exists.** `site/js/chart-3d.js` dynamically loads the vendored Three.js only when the visitor selects 3D, uses real chart snapshot data, disposes resources, and falls back to 2D when WebGL is unavailable or reduced motion is preferred. It should be preserved, not replaced with decorative/fake chart values.

## Changes implemented on this branch

- Restored a two-column desktop hero with the existing celestial orrery visible; tablet and phone layouts collapse to one column.
- Widened the main desktop container and added responsive container widths in the final-loaded polish stylesheet.
- Added a compact responsive footer with exactly two navigation groups:
  - Explore: Kundli, Daily & Muhurta, Compatibility, Guides.
  - Information: About, Methodology, Privacy, Contact.
- Kept copyright, AGPL-3.0 acknowledgement, source-code link and third-party licence-notes link in one compact legal line.
- Removed RSS, Follow, Press, Developers/API, Accuracy and Corrections from the permanent footer. Their destinations remain in the project; key links are relocated to the relevant About/Methodology pages by the generator source.
- Updated `tools/gen-pages/template.mjs` so generated pages use the same two-group footer and a three-column brand/footer layout. Language links are no longer duplicated in the footer; the language selector remains in the site navigation.
- Updated `tools/gen-pages/generate.mjs` so the About page links to Press and Developers, and the Methodology page links to Accuracy, Corrections and open-source licence notes.
- Removed the duplicate privacy/SEO strip immediately above the homepage footer.
- Consolidated duplicate Guides navigation in the homepage drawer.
- Added reduced-motion handling for the decorative orrery and responsive footer styling.

## Files changed

- `site/index.html`
- `site/css/styles.css`
- `site/css/polish-overrides.css`
- `tools/gen-pages/template.mjs`
- `tools/gen-pages/generate.mjs`

## Required before approval

The generated static pages under `site/` have **not** yet been regenerated from the updated generator. Do not manually edit thousands of generated files. Run the documented generator once, review the diff, then run the project QA and browser checks.

Required verification:
- Desktop wide (1440px+), laptop (1024px), tablet (768px), iPhone-sized (390px and 430px).
- Light, dark, and system theme.
- Homepage calculator view, generated result, 2D chart, 3D chart, Matching, Daily, Astrocartography, Method & Guides, drawer, Saved Profiles, export/print.
- Every generated page footer, related-links disclosure, language variant, legal/source links and internal destinations.
- No console errors, failed requests, horizontal overflow, duplicate IDs, or broken internal links.
- SEO metadata, canonical/hreflang, JSON-LD, sitemap/feed and crawlable page content unchanged except intended footer/content navigation cleanup.
- Accessibility: keyboard-only navigation, focus visibility, dialog/drawer focus, native details disclosure, contrast and reduced motion.
- Capture before/after screenshots at the same viewport/theme for desktop and iPhone.

No merge, deployment, or main-branch update is authorized by this audit.
