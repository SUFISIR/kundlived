#!/usr/bin/env node
/**
 * verify-themes.mjs — Batch 1 theme suite, updated for the 2035
 * terminal palettes (owner-directed Light/Dark Cosmic in
 * css/terminal.css, loaded last; thresholds unchanged).
 *
 * Parses css/terminal.css and proves, for every mode (Auto-light =
 * base, Auto-dark = the prefers-color-scheme block, Paper, Light,
 * Dark):
 *  - the text pairs meet WCAG AA (>= 4.5:1): body text on bg/surface/
 *    surface-2, muted text on bg/surface, accent on bg/surface,
 *    on-accent on accent (button ink), good/warn/bad on their tint
 *    backgrounds, the gold-as-text colour on bg, map label on map bg;
 *  - the chart graphical pairs meet >= 3:1 (planet/line/asc ink on
 *    the chart house fill);
 * and structurally:
 *  - all three explicit data-theme blocks exist, the system-dark
 *    media block is gated on NO explicit theme (an explicit Paper/
 *    Light/Dark choice always wins over the device preference),
 *  - the @media print block forces the paper palette from every mode,
 *  - app.js cycles Auto → Paper → Light → Dark → Auto,
 *  - index.html's pre-paint script knows "paper" and the dark
 *    theme-color meta matches the observatory bg.
 */
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) pass++;
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}

const css = readFileSync(new URL("../css/terminal.css", import.meta.url), "utf8");
const appJs = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");

function blockAfter(marker) {
  const i = css.indexOf(marker);
  if (i < 0) return null;
  const open = css.indexOf("{", i);
  let depth = 0;
  for (let j = open; j < css.length; j++) {
    if (css[j] === "{") depth++;
    else if (css[j] === "}" && --depth === 0) return css.slice(open + 1, j);
  }
  return null;
}
function varsOf(block) {
  const out = {};
  if (!block) return out;
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}
const base = varsOf(blockAfter(":root {"));
const mediaDarkRaw = blockAfter('@media (prefers-color-scheme: dark)');
const mediaDark = varsOf(mediaDarkRaw);
const paper = varsOf(blockAfter(':root[data-theme="paper"]'));
const light = varsOf(blockAfter(':root[data-theme="light"]'));
const dark = varsOf(blockAfter(':root[data-theme="dark"]'));

check("paper block exists with the Light Cosmic bg", paper.bg === "#FAF8F1", JSON.stringify(paper.bg));
check("light block exists with the Light Cosmic bg", light.bg === "#FAF8F1", JSON.stringify(light.bg));
check("dark block exists with the Dark Cosmic bg", dark.bg === "#070B18", JSON.stringify(dark.bg));
check("base (Auto-light) is the Light Cosmic palette", base.bg === "#FAF8F1" && base.accent === "#A61C1C");
check("system-dark media block exists and matches explicit dark",
  mediaDark.bg === "#070B18" && mediaDark.surface === dark.surface && mediaDark.text === dark.text);
check("system-dark media block is gated on no explicit theme",
  /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme\]\)/.test(css));
check("paper block is complete (same key set as base)",
  Object.keys(base).filter((k) => k !== "radius" && k !== "radius-lg").every((k) => k in paper || k.startsWith("font")),
  Object.keys(base).filter((k) => !(k in paper)).join(","));

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

const MODES = [
  ["auto-light", base, "#8A6414"],
  ["auto-dark", { ...base, ...mediaDark }, null], // gold text = var(--gold)
  ["paper", paper, "#8A6414"],
  ["light", light, "#8A6414"],
  ["dark", dark, null],
];
const TEXT_PAIRS = [
  ["text", "bg"], ["text", "surface"], ["text", "surface-2"],
  ["text-muted", "bg"], ["text-muted", "surface"],
  ["accent", "bg"], ["accent", "surface"],
  ["on-accent", "accent"],
  ["good", "good-bg"], ["warn", "warn-bg"], ["bad", "bad-bg"],
  ["map-label", "map-bg"],
];
const GRAPHIC_PAIRS = [
  ["chart-planet", "chart-house"], ["chart-line", "chart-house"], ["chart-asc", "chart-house"],
];
// Map tokens live inside each mode block in terminal.css.
function mapVarsFor(modeName, v) { return v; }
for (const [name, v0, goldText] of MODES) {
  const v = { ...v0, ...mapVarsFor(name, v0) };
  for (const [fg, bg] of TEXT_PAIRS) {
    if (!v[fg] || !v[bg]) { check(`${name}: ${fg}/${bg} defined`, false, "missing token"); continue; }
    const r = ratio(v[fg], v[bg]);
    check(`${name}: ${fg} on ${bg} >= 4.5`, r >= 4.5, `${r.toFixed(2)} (${v[fg]} on ${v[bg]})`);
  }
  const gt = goldText || v.gold;
  const rg = ratio(gt, v.bg);
  check(`${name}: gold-as-text on bg >= 4.5`, rg >= 4.5, `${rg.toFixed(2)} (${gt} on ${v.bg})`);
  for (const [fg, bg] of GRAPHIC_PAIRS) {
    const r = ratio(v[fg], v[bg]);
    check(`${name}: ${fg} on ${bg} >= 3.0`, r >= 3.0, `${r.toFixed(2)}`);
  }
}

// Print: the paper palette is forced from every mode.
const printBlock = blockAfter("@media print");
check("print block exists", !!printBlock);
check("print selector covers paper/light/dark",
  /:root, :root\[data-theme="paper"\], :root\[data-theme="light"\], :root\[data-theme="dark"\]/.test(css));
check("print forces a white bg", !!printBlock && /--bg: #FFFFFF/.test(printBlock));

// App wiring: cycle order + pre-paint knowledge.
check("app.js cycle is Auto → Paper → Light → Dark → Auto",
  appJs.includes('auto: "paper", paper: "light", light: "dark", dark: "auto"'));
check("pre-paint script applies the paper mode", indexHtml.includes('kvTheme === "paper"'));
check("pre-paint migrates a legacy stored light to paper once",
  indexHtml.includes('kv-theme-v2') && indexHtml.includes('kvTheme = "paper"'));
check("dark theme-color meta matches the Dark Cosmic bg",
  indexHtml.includes('<meta name="theme-color" content="#070B18" media="(prefers-color-scheme: dark)">'));
check("terminal.css is linked after redesign.css",
  indexHtml.indexOf("css/terminal.css") > indexHtml.indexOf("css/redesign.css") &&
  indexHtml.indexOf("css/terminal.css") > 0);
check("theme choice mirrors to kundlived-theme without dropping kv-theme",
  indexHtml.includes('localStorage.setItem("kundlived-theme"') &&
  appJs.includes('localStorage.setItem("kundlived-theme"') &&
  appJs.includes('localStorage.setItem("kv-theme", next)'));

console.log(`verify-themes: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
