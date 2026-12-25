# Design polish (Stage 6)

Owner request: draw on
[bradtraversy/design-resources-for-developers](https://github.com/bradtraversy/design-resources-for-developers)
(MIT-licensed curated list) to make the site "more smoother and cool".
This pass is a polish, not a rebrand: the Parchment & Kumkum identity,
all four themes, layout, type and strings are unchanged. Everything
added is CSS transitions/animations plus ~90 lines of vanilla JS in
`site/js/app.js`; no library, font, icon or asset was imported.

## Baseline (measured before the pass)

Shipped assets (raw / gzip-9, per file summed):

| Bundle | Before raw | Before gzip | After raw | After gzip | Δ gzip |
|---|---|---|---|---|---|
| CSS (tokens + styles + theme + redesign) | 132,958 | 35,873 | 143,226 | 38,545 | +2,672 |
| App JS (`site/js/*.js`, 43 files) | 1,097,280 | 321,435 | 1,101,532 | 323,014 | +1,579 |
| `index.html` | 166,075 | 44,211 | 166,787 | 44,318 | +107 |
| **Total** | | **401,519** | | **405,877** | **+4,358 (+1.1%)** |

Motion that already existed: 0.15s colour/border transitions on nav,
buttons, tabs, seg controls and table rows; the result section's
`rise` fade; accordion height animation via `grid-template-rows`
(Method `.acc-body`, reading cards `.rc-body`); chevron rotations;
toast-in; the engine-status pulse; smooth anchor scrolling; a global
`prefers-reduced-motion` kill switch in the theme. Missing: view and
sub-tab transitions, press feedback beyond the primary CTA, card
hover, any loading placeholder (waits were blank panels + a status
line), a sliding seg indicator, native `<details>` animation, and
JS smooth-scrolls ignored reduced-motion.

## What was added

All in `site/css/redesign.css` §6 (last cascade layer, token-driven),
motion tokens in `site/css/tokens.css` (`--dur-fast/med/slow`,
`--ease-out`, `--press-scale`), helpers in `site/js/app.js`
(`kvEnter`/`kvReveal`/`kvSkeleton`/`kvSegThumb`/`kvScrollBehavior`),
skeleton markup in `site/index.html`.

- **View + sub-tab transitions** — fade + 8px rise (`kv-rise`,
  0.28s view / 0.15s sub-tab) when `setView`/`setResultTab` actually
  change. Classes are removed on `animationend` (target-checked) or
  a 950ms timeout, and keyframes end at opacity 1, so nothing can be
  left invisible.
- **Result reveal** — staggered fade+rise of folio head, panchanga
  strip, workspace columns and planet cards (30–150ms delays) after
  a generate; same for the matching result panel and Daily panels.
- **Loading skeletons** — shimmering placeholder bars (chart square +
  rows for the kundli, rows for matching/daily) while the worker
  computes, with `aria-busy` on the owning section. Daily/matching
  skeletons only show while their panels are still blank, so
  re-renders don't make content jump. Skeleton markup is
  `aria-hidden`; the existing `role="status"` line carries the words.
- **Button/press feedback** — every pressable scales to 0.98 on
  `:active` (ripple-free); the primary CTA's hover lift now actually
  transitions (transform joined the transition list — it used to
  jump). Disabled buttons stay still.
- **Card hover/press** — planet/yoga/sangam/rashifal/promise/panchanga
  cards lift 2px with a deeper shadow and gold border, gated to
  `@media (hover: hover) and (pointer: fine)` so touch gets no
  hover-only affordance; press settles to 0.995.
- **Segmented-control sliding thumb** — one absolutely-positioned
  pill per `.seg` (9 controls) slides/resizes to the pressed button
  via transform; decorative (`aria-hidden`, `pointer-events:none`),
  layout-neutral (540px geometry unaffected), and the pressed
  button keeps its own background until the thumb is positioned, so
  no-JS and hidden views look exactly as before.
- **Accordion animation** — native `<details>` gets a content
  fade+rise on open (a `::details-content` height transition was
  rejected: large open math-source details would re-animate their
  height on every Daily repaint); Method/reading accordions already
  height-animate via `grid-template-rows` and are untouched.
- **Focus-visible** — the existing 3px `var(--focus)` ring restated
  for summaries, seg buttons, result tabs and view tabs.
- **Smooth scrolling** — anchor offset now clears the sticky header
  (`scroll-padding-top`), and all 8 JS `scrollIntoView` calls use
  `kvScrollBehavior()`, so reduced-motion users get instant jumps
  (CSS alone cannot veto `behavior:"smooth"`).
- **Reduced motion** — §6i kills every Stage 6 animation/transition/
  press-scale, skeletons become static bars, on top of the theme's
  existing global kill switch. JS helpers also no-op.

## Resources from the list: used vs skipped

Used as *technique references only* — no code, asset or text was
copied from any of them, so no third-party licence attaches to the
shipped code (the list itself is MIT; nothing from it is vendored):

- **CSS Animations section — Animista** ("CSS Animations On
  Demand"): the fade+rise entrance (`kv-rise`) is the same family as
  Animista's fade-in/slide-in presets, re-derived with this site's
  own easing/duration tokens.
- **CSS Animations section — Hover.css**: the card/button hover
  treatment follows its transform-only hover-effect approach
  (translate/scale + shadow), hand-written against the pod tokens.
- **CSS Animations section — CSS Loaders & Spinners** (the section's
  pure-CSS loading-indicator entries): the skeleton shimmer is a
  gradient-position keyframe in that spirit, shaped like the result
  instead of a spinner.
- **Colors / Fonts / Icons / Design Inspiration sections**: consulted
  and deliberately not applied — the palette, fonts (already
  self-consistent, incl. Devanagari/Tamil) and inline-SVG icons are
  the site's identity; changing them would be a rebrand.

Deliberately skipped:

- **GSAP and every JS animation library** (Velocity, lax.js, Rellax,
  AOS/WOW scroll-reveal, three.js…): GSAP core alone is ~70KB
  minified (~27KB gzip) — roughly 7× this whole pass's gzip cost —
  to animate what CSS transitions already animate on the compositor.
  The site has no timeline/scroll-scrubbed choreography that needs
  it, and a new dependency would also need CSP/service-worker
  changes. Vanilla class toggles + CSS are the right weight here.
- **External fonts / icon fonts / icon CDNs** (Google Fonts extras,
  Font Awesome, etc.): privacy rule — no new third-party requests;
  existing fonts and inline SVG stay.
- **Stock photos / UI graphics / templates / CSS frameworks**:
  identity and weight; the hero mandala/orrery are already inline SVG.
- **Image compression tools**: no raster imagery was added, so
  nothing to compress; existing icons untouched.
- **Parallax / 3D tilt / shake / obnoxious effects**: wrong register
  for a calculation tool people print and trust.

## Verification

- Full battery (`/tmp/kv-battery.sh`, 36 suites incl. verify-themes
  and verify-shellfix): green, no CSS-string assertions needed
  updating.
- E2E (`site/tests/e2e-tabs.mjs`): new Stage 6 checks — skeleton
  appears during compute and hides after (MutationObserver),
  `kv-reveal` applied after generate, seg thumb geometry on the
  pressed button before/after D1→D9, focus-visible computed ring
  (3px solid), reduced-motion emulation → transition/animation
  durations `0s`/`none` and `scroll-behavior: auto`, motion restored
  when emulation clears; Stage 1 540px geometry checks included.
  Honest status: on this shared 1.5-CPU cell (a sibling ffmpeg job
  held >90% CPU for much of the session) the full suite is flaky at
  its worker-wait points — repeated runs timed out at "amanta
  festival note restored" (300s wait) or "app init (daily render)",
  and a pristine-HEAD worktree run failed the same way (215 passed,
  app-init timeout). One Stage 6 run completed the whole suite
  (316 passed; the 2 failures were the new skeleton/reveal checks'
  wait condition, since fixed to wait on the observer flags), an
  instrumented run passed amanta in <10s and reached 284 before an
  app-init timeout, and a focused Stage 6 harness (skeleton, reveal,
  seg geometry, focus ring, reduced motion, 540px) passed 10/10.
  Re-run the full e2e on an idle machine before merging.
- Print: skeletons/thumb hidden, reveal/enter animations off,
  `<details>` forced open (§6j).
