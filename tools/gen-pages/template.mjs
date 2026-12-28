/**
 * template.mjs — shared HTML shell for generated pages.
 *
 * 2035 redesign Phase C: the inline CSS below mirrors the app shell's
 * Light Cosmic / Dark Cosmic palettes (site/css/terminal.css) so
 * generated pages, the 27 hand-written guides and 404.html read as one
 * site with the calculator. Pages stay self-contained: values are
 * copied, never linked. If the terminal palettes change, re-copy them
 * here, regenerate, and re-apply the same block to the guides/404
 * (PAGE_CSS / footerHtml / bottomNavHtml are exported for that).
 *
 * Theme: a tiny pre-paint script reads the visitor's explicit choice
 * (localStorage "kv-theme", mirrored "kundlived-theme") and sets
 * data-theme before first paint; without a choice the OS
 * prefers-color-scheme decides. Previously generated pages ignored
 * the explicit choice and followed the OS only.
 *
 * Fonts: the same Google Fonts stylesheet URL as site/index.html
 * (Cormorant Garamond + Inter + Noto Devanagari/Tamil, display=swap),
 * so the families named in the CSS actually load and the stylesheet
 * is cache-shared with the homepage. CSP already allows the origins;
 * the privacy page wording was updated in the same change.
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

/* Pre-paint theme + fonts, shared verbatim by generated pages,
 * guides and 404. Read-only: never writes localStorage. */
export const HEAD_EXTRAS = `  <meta name="theme-color" content="#FAF8F1">
  <meta name="theme-color" content="#070B18" media="(prefers-color-scheme: dark)">
  <script>try{var t=localStorage.getItem("kv-theme");if(t!=="dark"&&t!=="light"&&t!=="paper"){var m=localStorage.getItem("kundlived-theme");t=(m==="dark"||m==="light")?m:null;}if(t)document.documentElement.dataset.theme=t;}catch(e){}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Serif+Devanagari:wght@500;600&family=Noto+Sans+Tamil:wght@400;600&family=Noto+Serif+Tamil:wght@500;600&display=swap" rel="stylesheet">`;

const LIGHT_VARS = `--bg:#FAF8F1; --bg2:#F0EEE7; --surface:#FFFFFF; --glass:rgba(255,255,255,.84); --surface-2:#F0EEE7; --ink:#172033; --muted:#687184; --accent:#A61C1C; --accent-hover:#8C1616; --on-accent:#FFFFFF; --gold:#B78A32; --gold-hi:#DFBD72; --gold-text:#8A6414; --gold-soft:#F7ECD2; --navy:#365C96; --border:rgba(90,75,45,.16); --focus:#365C96; --kicker:#8A6414; --star:rgba(54,92,150,.20); --star-2:rgba(183,138,50,.26); --shadow-card:0 1px 2px rgba(23,32,51,.05),0 14px 34px -22px rgba(23,32,51,.30); --shadow-pop:0 28px 60px -28px rgba(23,32,51,.38); color-scheme:light;`;
const DARK_VARS = `--bg:#070B18; --bg2:#0D1426; --surface:#111C30; --glass:rgba(19,29,49,.88); --surface-2:#0D1426; --ink:#F4F1E9; --muted:#A0ACC0; --accent:#E45A64; --accent-hover:#F0808A; --on-accent:#070B18; --gold:#D9B35E; --gold-hi:#F0D48C; --gold-text:#D9B35E; --gold-soft:#2A2118; --navy:#72A9F7; --border:rgba(220,190,120,.17); --focus:#72A9F7; --kicker:#D9B35E; --star:rgba(244,241,233,.55); --star-2:rgba(114,169,247,.45); --shadow-card:0 1px 2px rgba(0,0,0,.40),0 16px 36px -22px rgba(0,0,0,.75); --shadow-pop:0 30px 64px -28px rgba(0,0,0,.80); color-scheme:dark;`;

export const PAGE_CSS = `
  :root { ${LIGHT_VARS} --radius:14px; --radius-lg:22px; }
  @media (prefers-color-scheme: dark) { :root:not([data-theme]) { ${DARK_VARS} } }
  :root[data-theme="dark"] { ${DARK_VARS} }
  @media print { :root { ${LIGHT_VARS} --shadow-card:none; --shadow-pop:none; } }
  * { box-sizing: border-box; }
  html { overflow-x: clip; }
  body { margin:0; color:var(--ink); font-family:"Inter","Noto Sans Devanagari","Noto Sans Tamil",system-ui,-apple-system,"Segoe UI",sans-serif; line-height:1.65; -webkit-font-smoothing:antialiased; overflow-x:clip;
    background:radial-gradient(60rem 34rem at 85% -10%,color-mix(in srgb,var(--gold) 14%,transparent),transparent 62%),radial-gradient(52rem 30rem at -10% 22%,color-mix(in srgb,var(--navy) 13%,transparent),transparent 60%),linear-gradient(180deg,var(--bg),var(--bg2) 55%,var(--bg)); }
  body::before { content:""; position:fixed; inset:0; z-index:0; pointer-events:none; background-size:720px 720px;
    background-image:radial-gradient(1.5px 1.5px at 12% 18%,var(--star),transparent 60%),radial-gradient(1px 1px at 28% 64%,var(--star-2),transparent 60%),radial-gradient(1.5px 1.5px at 44% 10%,var(--star),transparent 60%),radial-gradient(1px 1px at 61% 38%,var(--star),transparent 60%),radial-gradient(2px 2px at 76% 14%,var(--star-2),transparent 60%),radial-gradient(1px 1px at 88% 52%,var(--star),transparent 60%),radial-gradient(1.5px 1.5px at 8% 82%,var(--star-2),transparent 60%),radial-gradient(1px 1px at 36% 90%,var(--star),transparent 60%),radial-gradient(1.5px 1.5px at 68% 78%,var(--star),transparent 60%),radial-gradient(1px 1px at 94% 86%,var(--star-2),transparent 60%); }
  ::selection { background:var(--gold-hi); color:#172033; }
  .wrap { position:relative; z-index:1; max-width:48rem; margin:0 auto; padding:1.25rem 1.1rem 3rem; }
  header.site { display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap; padding:.65rem .9rem; margin-bottom:1.6rem; background:var(--glass); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-card); }
  @supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))) { header.site,.card,.fact,.related,.related-guides,footer,.bottom-nav { backdrop-filter:blur(14px) saturate(1.12); -webkit-backdrop-filter:blur(14px) saturate(1.12); } }
  .logo { font-family:"Cormorant Garamond","Noto Serif Devanagari","Noto Serif Tamil",Georgia,"Times New Roman",serif; font-size:1.55rem; font-weight:700; color:var(--ink); text-decoration:none; display:inline-flex; align-items:center; gap:.45rem; min-height:46px; }
  .logo-mark { color:var(--gold-text); font-size:1.15rem; }
  .logo b { color:var(--accent); }
  .logo:hover { color:var(--ink); }
  header.site nav a { color:var(--navy); font-weight:600; text-decoration:none; display:inline-flex; align-items:center; min-height:46px; padding:.45rem .95rem; border:1px solid var(--border); border-radius:999px; background:var(--surface); }
  header.site nav a:hover { color:var(--ink); border-color:var(--gold); }
  nav.crumbs { font-size:.92rem; color:var(--muted); margin-bottom:1rem; }
  nav.crumbs a { color:var(--navy); font-weight:600; text-decoration:none; display:inline-block; padding:.35rem .1rem; }
  h1 { font-family:"Cormorant Garamond","Noto Serif Devanagari","Noto Serif Tamil",Georgia,"Times New Roman",serif; font-size:clamp(2rem,6vw,2.9rem); font-weight:600; line-height:1.12; letter-spacing:-.01em; margin:.2rem 0 .6rem; overflow-wrap:break-word; }
  h2 { font-family:"Cormorant Garamond","Noto Serif Devanagari","Noto Serif Tamil",Georgia,"Times New Roman",serif; font-size:clamp(1.45rem,4vw,1.9rem); font-weight:600; line-height:1.18; margin:1.9rem 0 .45rem; }
  h3 { font-family:"Cormorant Garamond","Noto Serif Devanagari","Noto Serif Tamil",Georgia,"Times New Roman",serif; font-size:1.3rem; font-weight:600; line-height:1.25; }
  .kicker { color:var(--kicker); font-weight:700; letter-spacing:.1em; text-transform:uppercase; font-size:.78rem; }
  .muted { color:var(--muted); }
  a { text-underline-offset:3px; }
  a:hover { color:var(--accent-hover); }
  :focus-visible { outline:3px solid var(--focus); outline-offset:2px; border-radius:4px; }
  .card,.fix { background:var(--glass); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-card); padding:1.1rem 1.35rem; margin:1.4rem 0; }
  .fix h2 { margin-top:0; font-size:1.35rem; }
  .fix dl { display:grid; grid-template-columns:auto 1fr; gap:.2rem .9rem; margin:.6rem 0; }
  .fix dt { font-weight:700; } .fix dd { margin:0; }
  dt { font-weight:700; margin-top:.8rem; } dd { margin:.15rem 0 0; color:var(--muted); }
  ol.steps li { margin:.7rem 0; }
  .cta { display:inline-flex; align-items:center; justify-content:center; min-height:46px; background:linear-gradient(135deg,var(--gold-hi),var(--gold)); color:#172033; padding:.65rem 1.25rem; border:1px solid var(--gold); border-radius:var(--radius); font-weight:700; text-decoration:none; margin-top:.6rem; box-shadow:0 10px 26px -14px var(--gold); transition:transform .15s ease,box-shadow .15s ease; }
  .cta:hover { color:#172033; transform:translateY(-1px); }
  .wa { display:inline-flex; align-items:center; justify-content:center; min-height:46px; border:1px solid var(--accent); color:var(--accent); padding:.65rem 1.25rem; border-radius:var(--radius); font-weight:700; text-decoration:none; margin-top:.6rem; transition:background-color .15s ease; }
  .wa:hover { background:var(--gold-soft); color:var(--accent-hover); }
  table.data,table { width:100%; border-collapse:collapse; margin:.8rem 0; font-size:.95rem; font-variant-numeric:tabular-nums; }
  table.data th,table.data td,th,td { text-align:left; padding:.45rem .55rem; border-bottom:1px solid var(--border); overflow-wrap:break-word; }
  table.data th,th { background:var(--surface-2); color:var(--ink); font-weight:600; }
  td.num,th.num { text-align:right; font-variant-numeric:tabular-nums; }
  .facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(9.5rem,100%),1fr)); gap:.7rem; margin:1rem 0; }
  .fact { background:var(--glass); border:1px solid var(--border); border-radius:var(--radius); box-shadow:var(--shadow-card); padding:.7rem .9rem; }
  .fact .k { color:var(--muted); font-size:.78rem; text-transform:uppercase; letter-spacing:.06em; }
  .fact .v { font-weight:700; font-size:1.05rem; }
  input,select,textarea { background:var(--surface); color:var(--ink); border:1px solid var(--muted); border-radius:var(--radius); padding:10px 12px; font:inherit; max-width:100%; min-height:46px; }
  input[type="checkbox"],input[type="radio"] { accent-color:var(--accent); min-height:0; }
  button.cta { font:inherit; cursor:pointer; }
  img,iframe,video { max-width:100%; }
  ul.tight { margin:.4rem 0; padding-left:1.2rem; }
  .related,.related-guides { background:var(--glass); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-card); padding:1.1rem 1.35rem; margin:2rem 0 0; }
  .related h2,.related-guides h2 { margin-top:0; }
  .related ul,.related-guides ul { list-style:none; margin:.4rem 0 0; padding:0; }
  .related li,.related-guides li { padding:.55rem 0; border-top:1px solid var(--border); }
  .related li:first-child,.related-guides li:first-child { border-top:0; }
  .related li a,.related-guides li a { font-weight:650; }
  footer { background:var(--glass); border:1px solid var(--border); border-radius:var(--radius-lg); box-shadow:var(--shadow-card); margin-top:2.2rem; padding:1.4rem 1.35rem 1.1rem; color:var(--muted); font-size:.92rem; }
  .footer-grid { display:grid; grid-template-columns:1.4fr 1fr 1fr 1fr; gap:1.4rem; }
  .footer-brand .logo { font-size:1.4rem; min-height:0; }
  .footer-brand p { margin:.45rem 0; }
  .footer-langs a { color:var(--navy); font-weight:600; text-decoration:none; display:inline-block; padding:.3rem .15rem; }
  .footer-group h3 { font-family:"Inter","Noto Sans Devanagari","Noto Sans Tamil",system-ui,sans-serif; font-size:.8rem; font-weight:700; letter-spacing:.09em; text-transform:uppercase; color:var(--gold-text); margin:.2rem 0 .55rem; }
  .footer-group a { display:flex; align-items:center; min-height:34px; color:var(--muted); text-decoration:none; padding:.18rem 0; }
  .footer-group a:hover { color:var(--ink); text-decoration:underline; }
  .footer-legal { border-top:1px solid var(--border); margin-top:1.1rem; padding-top:.85rem; font-size:.85rem; }
  .footer-legal p { margin:.3rem 0; }
  .footer-legal a { color:var(--navy); }
  a:visited, footer a, .card a, p a, li a { color:var(--accent); }
  .footer-group a,.footer-langs a,.footer-legal a,.bottom-nav a,header.site nav a,nav.crumbs a { color:var(--muted); }
  .footer-langs a,.footer-legal a,header.site nav a,nav.crumbs a { color:var(--navy); }
  .skip-link { position:absolute; left:-9999px; top:0; background:var(--surface); color:var(--accent); padding:.7rem 1rem; z-index:99; border-radius:0 0 var(--radius) 0; font-weight:700; }
  .skip-link:focus { left:0; }
  .bottom-nav { display:none; }
  #kv-cookie-banner { background:var(--glass) !important; color:var(--ink) !important; border:1px solid var(--border) !important; border-radius:var(--radius-lg) !important; box-shadow:var(--shadow-pop) !important; }
  #kv-cookie-banner a { color:var(--accent) !important; }
  #kv-cookie-accept { background:var(--accent) !important; color:var(--on-accent) !important; border-color:var(--accent) !important; }
  #kv-cookie-reject,#kv-cookie-settings { background:var(--surface) !important; color:var(--ink) !important; border-color:var(--border) !important; }
  @media (max-width:768px) {
    body { padding-bottom:calc(82px + env(safe-area-inset-bottom,0px)); }
    .wrap { padding:1rem .95rem 2.2rem; }
    header.site { flex-wrap:nowrap; padding:.5rem .7rem; }
    .logo { font-size:1.32rem; }
    header.site nav a { padding:.4rem .7rem; font-size:.9rem; white-space:nowrap; }
    table.data,table { display:block; overflow-x:auto; -webkit-overflow-scrolling:touch; font-size:.88rem; }
    table.data th,table.data td,th,td { padding:.38rem .42rem; }
    .footer-grid { grid-template-columns:1fr 1fr; }
    .footer-brand { grid-column:1 / -1; }
    .bottom-nav { position:fixed; left:12px; right:12px; bottom:calc(10px + env(safe-area-inset-bottom,0px)); z-index:80; display:grid; grid-template-columns:repeat(4,1fr); gap:4px; padding:6px; background:var(--glass); border:1px solid var(--border); border-radius:30px; box-shadow:var(--shadow-pop); }
    .bottom-nav a { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-height:52px; padding:6px 2px; border-radius:22px; color:var(--muted); text-decoration:none; font-size:.78rem; font-weight:600; transition:background-color .15s ease,color .15s ease; }
    .bottom-nav a:hover,.bottom-nav a:active { color:var(--ink); background:var(--surface-2); }
    .bottom-nav svg { width:21px; height:21px; flex:none; }
    #kv-cookie-banner,#kv-cookie-settings { bottom:calc(94px + env(safe-area-inset-bottom,0px)) !important; }
  }
  @media (max-width:420px) { .footer-grid { grid-template-columns:1fr; } .card,.fix,.related,.related-guides,footer { padding:1rem 1.05rem; } }
  @media (prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none !important; animation:none !important; scroll-behavior:auto !important; } }
  @media print { body { background:#fff; padding-bottom:0; } body::before,.bottom-nav,header.site nav,.wa { display:none !important; } .wrap { max-width:none; } .card,.fix,.related,.related-guides,footer,header.site { box-shadow:none; background:#fff; } }
`;

const FOOTER_LABELS = {
  en: { explore: "Explore", info: "Information", method: "Methodology" },
  hi: { explore: "जानें", info: "जानकारी", method: "पद्धति" },
  mr: { explore: "जाणून घ्या", info: "माहिती", method: "पद्धत" },
  ta: { explore: "ஆராயுங்கள்", info: "தகவல்", method: "முறை" },
};
const LANG_NOTE = {
  hi: "<p>नोट: शीर्षक और लेबल हिन्दी में हैं; लंबा विवरण अभी अंग्रेज़ी में है।</p>",
  mr: "<p>टीप: शीर्षके आणि लेबल मराठीत आहेत; तपशीलवार मजकूर सध्या इंग्रजीत आहे.</p>",
  ta: "<p>குறிப்பு: தலைப்புகள் மற்றும் லேபிள்கள் தமிழில் உள்ளன; விரிவான உரை இப்போது ஆங்கிலத்தில் உள்ளது.</p>",
};

/** Compact premium footer, matching the app shell: brand + one-line
 *  description, three compact link groups, legal/licence line.
 *  `note` keeps a page-specific licence sentence (accuracy/corrections
 *  guides) without reviving the old keyword-link paragraphs. */
export function footerHtml(lang = "en", note = "") {
  const L = FOOTER_LABELS[lang] || FOOTER_LABELS.en;
  return `<footer>
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="logo" href="/"><span class="logo-mark" aria-hidden="true">❖</span> Kundli<b>Ved</b></a>
          <p>Free, transparent Vedic astrology — Swiss Ephemeris calculations in your browser, every setting printed on your chart. For study and guidance only.</p>
          ${LANG_NOTE[lang] || ""}
          <p class="footer-langs"><a href="/hi/">हिन्दी</a> · <a href="/mr/">मराठी</a> · <a href="/ta/">தமிழ்</a></p>
        </div>
        <nav class="footer-group" aria-label="${L.explore}">
          <h3>${L.explore}</h3>
          <a href="/free-kundli/">Free Kundli</a>
          <a href="/kundli-matching/">Kundli Matching</a>
          <a href="/panchang-today/">Panchang Today</a>
          <a href="/calendar/">Festival Calendar</a>
          <a href="/nakshatra/">Nakshatras</a>
          <a href="/rashi/">Rashis</a>
          <a href="/guides/">Guides</a>
        </nav>
        <nav class="footer-group" aria-label="${L.info}">
          <h3>${L.info}</h3>
          <a href="/about/">About</a>
          <a href="/privacy/">Privacy</a>
          <a href="/contact/">Contact</a>
          <a href="/press/">Press</a>
          <a href="/developers/">Developers &amp; API</a>
          <a href="/follow/">Follow KundliVed</a>
          <a href="/feed.xml">RSS feed</a>
        </nav>
        <nav class="footer-group" aria-label="${L.method}">
          <h3>${L.method}</h3>
          <a href="/method/">Method &amp; Benchmark</a>
          <a href="/guides/accuracy">Accuracy</a>
          <a href="/guides/corrections">Corrections log</a>
          <a href="/api/v1/index.json">Static JSON API</a>
          <a href="/widget/">Panchang Widget</a>
        </nav>
      </div>
      <div class="footer-legal">
        ${note ? `<p>${note}</p>` : ""}
        <p>Computed with Swiss Ephemeris, Lahiri ayanamsa, sunrise at the centre of the Sun's disc with no refraction (the PyJHora convention), printed openly on every page. These public pages contain no personal data; the calculator never stores birth data on a server.</p>
        <p>© KundliVed. Open source under AGPL-3.0 (calculation engine: Swiss Ephemeris, AGPL-3.0-or-later) — <a href="https://github.com/SUFISIR/kundlived">Source code</a> · Place data: <a href="https://www.geonames.org/">GeoNames</a> (CC BY 4.0) · Geocoding: <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0)</p>
      </div>
    </footer>`;
}

const NAV_LABELS = {
  en: ["Home", "Kundli", "Tools", "Profile"],
  hi: ["होम", "कुंडली", "टूल्स", "प्रोफ़ाइल"],
  mr: ["होम", "कुंडली", "टूल्स", "प्रोफाइल"],
  ta: ["முகப்பு", "ஜாதகம்", "கருவிகள்", "சுயவிவரம்"],
};
const NAV_ICONS = [
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/></svg>',
];
/** Floating mobile bottom nav (<=768px), same feel as the app shell.
 *  Profile deep-links to /#profiles, which terminal-ui.js turns into
 *  the Saved Profiles modal. */
export function bottomNavHtml(lang = "en") {
  const [home, kundli, tools, profile] = NAV_LABELS[lang] || NAV_LABELS.en;
  const item = (href, icon, label) =>
    `<a href="${href}" aria-label="${label}">${icon}<span>${label}</span></a>`;
  return `<nav class="bottom-nav" aria-label="Mobile">
    ${item("/", NAV_ICONS[0], home)}
    ${item("/free-kundli/", NAV_ICONS[1], kundli)}
    ${item("/guides/", NAV_ICONS[2], tools)}
    ${item("/#profiles", NAV_ICONS[3], profile)}
  </nav>`;
}

/** Default "Related Tools & Guides" links (SEO foundation round):
 *  descriptive anchor text, never "click here". Pages may override
 *  with their own `related` list of [label, href, description].
 *  Capped at 4 in pageShell (2035 declutter). */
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
  const rel = (related === undefined ? RELATED_DEFAULT : related).slice(0, 4);
  const REL_H={hi:"संबंधित उपकरण और मार्गदर्शिकाएँ",mr:"संबंधित साधने आणि मार्गदर्शके",ta:"தொடர்புடைய கருவிகள் மற்றும் வழிகாட்டிகள்"};
  const relatedHtml = rel.length ? `
    <section class="related">
      <h2>${REL_H[lang]||"Related Tools &amp; Guides"}</h2>
      <ul>${rel.map(([label, href, desc]) =>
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
${HEAD_EXTRAS}
${GA_SNIPPET}
  <style>${PAGE_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>
  <div class="wrap">
    <header class="site">
      <a class="logo" href="/"><span class="logo-mark" aria-hidden="true">❖</span> Kundli<b>Ved</b></a>
      <nav><a href="/">Birth Chart Calculator</a></nav>
    </header>
    ${crumbsHtml}
    <main id="main">
    ${body}
    </main>
    ${wa}
    ${relatedHtml}
    ${footerHtml(lang)}
  </div>
  ${bottomNavHtml(lang)}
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
