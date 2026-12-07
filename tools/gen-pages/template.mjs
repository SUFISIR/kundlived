/**
 * template.mjs — shared HTML shell for Phase C generated pages.
 *
 * Self-contained <style> in the same Parchment & Kumkum palette as the
 * hand-written guides (site/guides/*.html), so generated pages and
 * guides read as one site. No per-page JS. Links are absolute.
 */
export const SITE = "https://kundlived.pages.dev";

export const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const CSS = `
  :root { --bg:#FAF6EC; --surface:#FFFFFF; --ink:#1F1B16; --muted:#6B6257; --accent:#A61C1C; --gold:#C68B17; --border:#E8DECB; }
  @media (prefers-color-scheme: dark) { :root { --bg:#1E1511; --surface:#2A1D17; --ink:#F5EBDD; --muted:#C9BBA6; --border:#4A382C; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font-family:"Inter", system-ui, sans-serif; line-height:1.65; }
  .wrap { max-width:46rem; margin:0 auto; padding:1.5rem 1.1rem 3rem; }
  header.site { display:flex; justify-content:space-between; align-items:baseline; border-bottom:1px solid var(--border); padding-bottom:.8rem; margin-bottom:1.6rem; }
  .logo { font-family:"Cormorant Garamond", Georgia, serif; font-size:1.5rem; font-weight:700; color:var(--ink); text-decoration:none; }
  .logo b { color:var(--accent); }
  nav.crumbs { font-size:.92rem; color:var(--muted); margin-bottom:1rem; }
  nav.crumbs a { color:var(--accent); font-weight:600; text-decoration:none; }
  h1 { font-family:"Cormorant Garamond", Georgia, serif; font-size:2.05rem; line-height:1.2; margin:.2rem 0 .6rem; }
  h2 { font-family:"Cormorant Garamond", Georgia, serif; font-size:1.4rem; margin:1.8rem 0 .4rem; }
  .kicker { color:var(--gold); font-weight:700; letter-spacing:.12em; text-transform:uppercase; font-size:.75rem; }
  .muted { color:var(--muted); }
  .card { background:var(--surface); border:1px solid var(--border); border-radius:1rem; padding:1rem 1.2rem; margin:1.4rem 0; }
  .cta { display:inline-block; background:var(--accent); color:#FFF7EA; padding:.7rem 1.3rem; border-radius:.55rem; font-weight:700; text-decoration:none; margin-top:.6rem; }
  .wa { display:inline-block; border:1px solid var(--accent); color:var(--accent); padding:.55rem 1.1rem; border-radius:.55rem; font-weight:700; text-decoration:none; margin-top:.6rem; }
  table.data { width:100%; border-collapse:collapse; margin:.8rem 0; font-size:.95rem; }
  table.data th, table.data td { text-align:left; padding:.38rem .5rem; border-bottom:1px solid var(--border); }
  table.data th { color:var(--muted); font-weight:600; }
  .facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr)); gap:.7rem; margin:1rem 0; }
  .fact { background:var(--surface); border:1px solid var(--border); border-radius:.6rem; padding:.6rem .8rem; }
  .fact .k { color:var(--muted); font-size:.8rem; text-transform:uppercase; letter-spacing:.06em; }
  .fact .v { font-weight:700; font-size:1.05rem; }
  ul.tight { margin:.4rem 0; padding-left:1.2rem; }
  footer { border-top:1px solid var(--border); margin-top:2.4rem; padding-top:1rem; color:var(--muted); font-size:.9rem; }
  footer a, .card a { color:var(--accent); }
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
  const relatedHtml = rel.length ? `
    <section class="related">
      <h2>Related Tools &amp; Guides</h2>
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
  <style>${CSS}</style>
</head>
<body>
  <div class="wrap">
    <header class="site">
      <a class="logo" href="/">Kundli<b>Ved</b></a>
      <nav><a href="/" style="color:var(--accent);font-weight:600;text-decoration:none;">Birth Chart Calculator</a></nav>
    </header>
    ${crumbsHtml}
    ${body}
    ${wa}
    ${relatedHtml}
    <footer>
      <p>Computed by KundliVed's own engine — Swiss Ephemeris, Lahiri ayanamsa,
      sunrise taken at the centre of the Sun's disc with no refraction (the PyJHora
      convention), printed openly on every page. These public pages contain no
      personal data; the calculator itself never stores birth data.</p>
      <p><a href="/">KundliVed</a> · <a href="/guides/accuracy">How we verify our numbers</a> ·
      <a href="/api/v1/index.json">Static JSON API</a> · AGPL-3.0</p>
      <p><a href="/about/">About</a> · <a href="/privacy/">Privacy</a> ·
      <a href="/contact/">Contact</a> · <a href="/press/">Press</a> ·
      <a href="/guides/">Guides</a></p>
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
