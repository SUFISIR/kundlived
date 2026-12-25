/**
 * template.mjs — shared HTML shell for Phase C generated pages.
 *
 * Self-contained <style> in the same Parchment & Kumkum palette as the
 * hand-written guides (site/guides/*.html), so generated pages and
 * guides read as one site. No per-page JS. Links are absolute.
 *
 * E-2 (Dec 2026): the token values below mirror the app's design
 * system exactly — kundlived-theme.css (paper + observatory-dark
 * palettes, incl. the Phase-7 focus colour) and css/tokens.css
 * component tokens (pod radius/padding, card shadow, table head,
 * kicker, button radius/padding). Pages stay self-contained: the
 * values are copied, never linked. If the theme values change,
 * re-copy them here and regenerate.
 */
export const SITE = "https://kundlived.pages.dev";

/** GA round (Dec 2026, owner-approved): Google Analytics 4, added
 *  alongside the cookieless Cloudflare counts. The standard gtag.js
 *  snippet, in <head> on every generated page; it measures aggregate
 *  usage only — birth details are calculated on-device and are never
 *  part of analytics. The privacy copy was rewritten in the same round
 *  to say exactly this (no more "no cookies" claims). */
export const GA_SNIPPET = `  <!-- Analytics loads only after explicit visitor opt-in. -->\n  <script defer src="/js/analytics-consent.js"></script>`;

export const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const CSS = `
  :root { --bg:#FAF6EC; --surface:#FFFFFF; --surface-2:#F5EFE0; --ink:#1F1B16; --muted:#6B6257; --accent:#A61C1C; --accent-hover:#8C1616; --on-accent:#FFFFFF; --gold:#C68B17; --gold-soft:#FDF6E4; --border:#E8DECB; --focus:#7D550A; --kicker:#7D550A; --radius:10px; --radius-lg:16px; --shadow-card:0 1px 2px rgb(42 27 22 / 0.05), 0 12px 32px -20px rgb(42 27 22 / 0.28); color-scheme:light; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0B0A14; --surface:#131122; --surface-2:#1B1830; --ink:#F4F3F8; --muted:#A8A4C4; --accent:#E0594F; --accent-hover:#EC766D; --on-accent:#1B1830; --gold:#F5B942; --gold-soft:#2A2118; --border:#2A2750; --focus:#F5B942; --kicker:#E3B04B; --shadow-card:0 1px 2px rgb(0 0 0 / 0.35), 0 12px 32px -20px rgb(0 0 0 / 0.6); color-scheme:dark; } }
  @media print { :root { --bg:#FAF6EC; --surface:#FFFFFF; --surface-2:#F5EFE0; --ink:#1F1B16; --muted:#6B6257; --accent:#A61C1C; --accent-hover:#8C1616; --on-accent:#FFFFFF; --gold:#C68B17; --gold-soft:#FDF6E4; --border:#E8DECB; --focus:#7D550A; --kicker:#7D550A; --shadow-card:none; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:"Inter", "Noto Sans Devanagari", "Noto Sans Tamil", system-ui, -apple-system, "Segoe UI", sans-serif; line-height:1.65; -webkit-font-smoothing:antialiased; }
  .wrap { max-width:46rem; margin:0 auto; padding:1.5rem 1.1rem 3rem; }
  header.site { display:flex; justify-content:space-between; align-items:baseline; border-bottom:1px solid var(--border); padding-bottom:.8rem; margin-bottom:1.6rem; }
  .logo { font-family:"Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Tamil", Georgia, "Times New Roman", serif; font-size:1.5rem; font-weight:700; color:var(--ink); text-decoration:none; }
  .logo b { color:var(--accent); }
  .logo:hover { color:var(--ink); }
  nav.crumbs { font-size:.92rem; color:var(--muted); margin-bottom:1rem; }
  nav.crumbs a { color:var(--accent); font-weight:600; text-decoration:none; }
  h1 { font-family:"Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Tamil", Georgia, "Times New Roman", serif; font-size:2.05rem; font-weight:600; line-height:1.2; margin:.2rem 0 .6rem; }
  h2 { font-family:"Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Tamil", Georgia, "Times New Roman", serif; font-size:1.4rem; font-weight:600; margin:1.8rem 0 .4rem; }
  h3 { font-family:"Cormorant Garamond", "Noto Serif Devanagari", "Noto Serif Tamil", Georgia, "Times New Roman", serif; font-size:1.25rem; font-weight:600; }
  .kicker { color:var(--kicker); font-weight:700; letter-spacing:.08em; text-transform:uppercase; font-size:.78rem; }
  .muted { color:var(--muted); }
  a { text-underline-offset:3px; }
  a:hover { color:var(--accent-hover); }
  :focus-visible { outline:3px solid var(--focus); outline-offset:2px; }
  .card { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-card); padding:1rem 1.25rem; margin:1.4rem 0; }
  .cta { display:inline-block; background:var(--accent); color:var(--on-accent); padding:10px 18px; border:1px solid var(--accent); border-radius:var(--radius); font-weight:700; text-decoration:none; margin-top:.6rem; transition:background-color .15s ease, border-color .15s ease; }
  .cta:hover { background:var(--accent-hover); border-color:var(--accent-hover); color:var(--on-accent); }
  .wa { display:inline-block; border:1px solid var(--accent); color:var(--accent); padding:10px 18px; border-radius:var(--radius); font-weight:700; text-decoration:none; margin-top:.6rem; transition:background-color .15s ease; }
  .wa:hover { background:var(--surface-2); }
  table.data { width:100%; border-collapse:collapse; margin:.8rem 0; font-size:.95rem; font-variant-numeric:tabular-nums; }
  table.data th, table.data td { text-align:left; padding:.38rem .5rem; border-bottom:1px solid var(--border); }
  table.data th { background:var(--surface-2); color:var(--ink); font-weight:600; }
  .facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr)); gap:.7rem; margin:1rem 0; }
  .fact { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius); box-shadow:var(--shadow-card); padding:.6rem .8rem; }
  .fact .k { color:var(--muted); font-size:.8rem; text-transform:uppercase; letter-spacing:.06em; }
  .fact .v { font-weight:700; font-size:1.05rem; }
  input, select, textarea { background:var(--surface); color:var(--ink); border:1px solid var(--muted); border-radius:var(--radius); padding:10px 12px; font:inherit; max-width:100%; }
  input[type="checkbox"], input[type="radio"] { accent-color:var(--accent); }
  ul.tight { margin:.4rem 0; padding-left:1.2rem; }
  footer { border-top:1px solid var(--border); margin-top:2.4rem; padding-top:1rem; color:var(--muted); font-size:.9rem; }
  a:visited, footer a, .card a, p a, li a { color:var(--accent); }
  .skip-link{position:absolute;left:-9999px;top:0;background:var(--surface);color:var(--accent);padding:.6rem 1rem;z-index:99} .skip-link:focus{left:0}
  @media (prefers-reduced-motion: reduce) { * { transition:none !important; } }
`;

/** Default "Related Tools & Guides" links (SEO foundation round):
 *  descriptive anchor text, never "click here". Pages may override
 *  with their own `related` list of [label, href, description]. */
export const RELATED_DEFAULT = [
  ["Free Kundli Calculator", "/", "Your full birth chart — vargas, dashas, Shadbala — computed in your browser — nothing stored on any server."],
  ["Daily Panchanga & Muhurta", "/panchang/", "Today's tithi, nakshatra, Rahu Kaal and muhurta windows for your city."],
  ["Ayanamsa Comparison — Lahiri vs KP vs Raman vs True Chitra", "/ayanamsa-comparison/", "See the four ayanamsas side by side, in degrees, and what the difference does to a chart."],
  ["Method & the 103-Chart Benchmark", "/method/", "How every number is calculated, and the published benchmark that verifies it."],
];

/**
 * pageShell({ title, description, path, crumbs: [[label, href]...],
 *             jsonld: [obj...], body, waText, lang, alternates, related })
 * path is the canonical (extensionless) path beginning with "/".
 * alternates: [{ hreflang, href }] — emitted as hreflang link tags.
 * related: [[label, href, description]...] — the Related section;
 * pass [] to suppress, omit for RELATED_DEFAULT.
 */
export function pageShell({ title, description, path, crumbs = [], jsonld = [], body, waText, lang = "en", alternates = [], related }) {
  const canonical = SITE + path;
  const altTags = alternates.map((a) =>
    `  <link rel="alternate" hreflang="${esc(a.hreflang)}" href="${SITE}${esc(a.href)}">`).join("\n");
  const rel = related === undefined ? RELATED_DEFAULT : related;
  const REL_H={hi:"संबंधित उपकरण और मार्गदर्शिकाएँ",mr:"संबंधित साधने आणि मार्गदर्शके",ta:"தொடர்புடைய கருவிகள் மற்றும் வழிகாட்டிகள்"};
  const relatedHtml = rel.length ? `
    <section class="related">
      <h2>${REL_H[lang]||"Related Tools &amp; Guides"}</h2>
      <ul class="tight">${rel.map(([label, href, desc]) =>
        `<li><a href="${esc(href)}">${esc(label)}</a>${desc ? ` — ${esc(desc)}` : ""}</li>`).join("")}</ul>
    </section>` : "";
  const crumbsHtml = crumbs.length
    ? `<nav class="crumbs">${crumbs.map(([label, href], i) =>
        `${i ? " › " : ""}<a href="${esc(href)}">${esc(label)}</a>`).join("")}</nav>`
    : "";
  const ld = [
    { "@type": "WebPage", name: title, description, url: canonical, isPartOf: { "@type": "WebSite", name: "KundliVed", url: SITE + "/" } },
    ...(crumbs.length ? [{
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map(([label, href], i) => ({
        "@type": "ListItem", position: i + 1, name: label, item: SITE + href,
      })),
    }] : []),
    ...jsonld,
  ];
  const wa = waText
    ? `<p><a class="wa" href="https://wa.me/?text=${encodeURIComponent(waText + " " + canonical)}" rel="noopener">Share on WhatsApp</a></p>`
    : "";
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${canonical}">
${altTags ? altTags + "\n" : ""}  <link rel="icon" href="/icons/icon-192.png" type="image/png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="KundliVed">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${SITE}/icons/og-1200x630.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${SITE}/icons/og-1200x630.png">
  <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": ld })}</script>
${GA_SNIPPET}
  <style>${CSS}</style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>
  <div class="wrap">
    <header class="site">
      <a class="logo" href="/">Kundli<b>Ved</b></a>
      <nav><a href="/" style="color:var(--accent);font-weight:600;text-decoration:none;">Birth Chart Calculator</a></nav>
    </header>
    ${crumbsHtml}
    <main id="main">
    ${body}
    </main>
    ${wa}
    ${relatedHtml}
    <footer>
      ${{hi:"<p>नोट: शीर्षक और लेबल हिन्दी में हैं; लंबा विवरण अभी अंग्रेज़ी में है।</p>",mr:"<p>टीप: शीर्षके आणि लेबल मराठीत आहेत; तपशीलवार मजकूर सध्या इंग्रजीत आहे.</p>",ta:"<p>குறிப்பு: தலைப்புகள் மற்றும் லேபிள்கள் தமிழில் உள்ளன; விரிவான உரை இப்போது ஆங்கிலத்தில் உள்ளது.</p>"}[lang]||""}
      <p>Computed by KundliVed's own engine — Swiss Ephemeris, Lahiri ayanamsa,
      sunrise taken at the centre of the Sun's disc with no refraction (the PyJHora
      convention), printed openly on every page. These public pages contain no
      personal data; the calculator itself never stores birth data.</p>
      <p><a href="/">KundliVed</a> · <a href="/guides/accuracy">How we verify our numbers</a> ·
      <a href="/api/v1/index.json">Static JSON API</a> · AGPL-3.0 ·
      <a href="https://github.com/SUFISIR/kundlived">Source code</a></p>
      <p><a href="/about/">About</a> · <a href="/privacy/">Privacy</a> ·
      <a href="/contact/">Contact</a> · <a href="/press/">Press</a> ·
      <a href="/guides/">Guides</a></p>
      <p><a href="/free-kundli/">Free Kundli</a> · <a href="/kundli-matching/">Kundli Matching</a> ·
      <a href="/hi/">हिन्दी</a> · <a href="/mr/">मराठी</a> · <a href="/ta/">தமிழ்</a> · <a href="/lagna-calculator/">Lagna Calculator</a> · <a href="/moon-sign-calculator/">Moon Sign Calculator</a> · <a href="/nakshatra-calculator/">Nakshatra Calculator</a> · <a href="/navamsa-chart-calculator/">Navamsa Calculator</a> · <a href="/vimshottari-dasha-calculator/">Dasha Calculator</a> · <a href="/daily/">Daily Panchang Post</a> · <a href="/panchang-today/">Panchang Today by City</a> ·
      <a href="/calendar/">Festival Calendar</a></p>
      <p>Place data: <a href="https://www.geonames.org/">GeoNames</a> (CC BY 4.0) · Geocoding: <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0) · AGPL-3.0 source: <a href="https://github.com/SUFISIR/kundlived">Source code (AGPL-3.0)</a></p>
      <p><a href="/nakshatra/">Nakshatras</a> · <a href="/rashi/">Rashis</a> ·
      <a href="/widget/">Panchang Widget</a> · <a href="/developers/">Developers &amp; API</a> ·
      <a href="/follow/">Follow KundliVed</a></p>
    </footer>
  </div>
</body>
</html>
`;
}

export const slugify = (name) => String(name)
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
export const MONTHS_SHORT = MONTHS_LONG.map((m) => m.slice(0, 3));

export function fmtDateLong(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
    new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dow}, ${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

export const isoOf = (y, m, d) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + n * 86400000);
  return isoOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
