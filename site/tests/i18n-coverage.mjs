// KundliVed — i18n coverage sweep (review round 2, item 11).
// Scope: every STATIC visible heading (h2/h3/h4), field label and
// button in index.html must either carry data-i18n (with a Hindi entry
// present in js/i18n.js) or appear in the documented allowlist below.
// Dynamic strings (rendered by JS from chart data) are out of scope —
// they follow the language through the name arrays in i18n.js.
//
// ALLOWLIST (id / pattern -> why it cannot or need not carry a key):
//  - folioTitle: text is set by JS (chart holder's name).
//  - zodiacSignName: text is set by JS (selected rashi, language-aware
//    via SIGNS_BY_LANG in zodiac-wheel.js).
//  - sankrantiHead: heading contains the dynamic #sankrantiYear span.
//  - langToggle: the toggle's label IS the other language's name.
//  - langChoice{En,Hi,Mr,Ta} (Phase D): language endonym buttons — each
//    language's name in its own script is identical in every UI
//    language by design (that is how language menus work).
//  - themeToggle: label is set by JS ("Theme: Auto/Light/Dark").
//  - accToggleAll: label is set by JS ("Expand all"/"Collapse all",
//    language-aware via accPaintToggle in app.js).
//  - copyBtnLabel / shareBtnLabel: JS status labels ("Copied!" etc.).
//  - submitBtn / matchBtn / varshaBtn / astroGoBtn / daily submit:
//    the translatable text lives on a child <span data-i18n>.
//  - sensSliderLabel parent label: contains a live value readout.
//  - seg controls [data-div]/[data-style]/[data-node], #savOn/#savOff,
//    #transitOn/#transitOff, #aspectOn/#aspectOff (Batch 2): technical
//    chart-convention controls (D1/D9, North/South/East, Mean/True
//    Node, overlay toggles) — proper-noun labels of the chart itself.
//  - #ovSensApply: its label sits beside the bilingual live readouts of the
//    sensitivity slider; the surrounding state line is translated in JS.
//  - #exportBtn: the translatable text lives on a child <span data-i18n>.
//  - #drawerBtn / #drawerCloseBtn / #profilesModalClose (redesign
//    round): pure icon glyphs (☰ / ×) — language-neutral symbols with
//    English aria-labels, identical in every UI language by design.
import { readFileSync } from "node:fs";
import { HI } from "../js/i18n.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
let pass = 0, fail = 0;
const bad = [];
const ok = (name, cond, extra = "") => { if (cond) { pass++; } else { fail++; bad.push(`${name} ${extra}`); } };

const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const ALLOW_IDS = new Set(["folioTitle", "zodiacSignName", "langToggle", "themeToggle", "accToggleAll", "submitBtn", "copySummaryBtn", "shareLinkBtn", "savOn", "savOff", "transitOn", "transitOff", "aspectOn", "aspectOff", "ovSensApply", "exportBtn", "langChoiceEn", "langChoiceHi", "langChoiceMr", "langChoiceTa", "drawerBtn", "drawerCloseBtn", "profilesModalClose"]);
const items = [];
for (const m of html.matchAll(/<(h2|h3|h4)([^>]*)>([\s\S]*?)<\/\1>/g)) items.push({ kind: m[1], attrs: m[2], inner: m[3] });
for (const m of html.matchAll(/<span class="field-label"([^>]*)>([\s\S]*?)<\/span>/g)) items.push({ kind: "label", attrs: m[1], inner: m[2] });
for (const m of html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)) items.push({ kind: "button", attrs: m[1], inner: m[2] });
// Final-QA extension (2026-12-06): <summary> elements are user-visible
// labels too — the "Show Math & Source" / "What does this mean?" class
// sat outside the sweep and stayed English in Hindi mode. They are
// swept from now on; every one must carry a key.
for (const m of html.matchAll(/<summary([^>]*)>([\s\S]*?)<\/summary>/g)) items.push({ kind: "summary", attrs: m[1], inner: m[2] });
// Same extension for .setting-label spans (chart-toolbar labels —
// Ayanamsa / Nodes / Transits / Aspects / SAV — the same blind spot).
for (const m of html.matchAll(/<span class="setting-label"([^>]*)>([\s\S]*?)<\/span>/g)) items.push({ kind: "setting-label", attrs: m[1], inner: m[2] });

let covered = 0, allowlisted = 0;
for (const it of items) {
  const id = (it.attrs.match(/id="([^"]+)"/) || [])[1];
  const key = (it.attrs.match(/data-i18n="([^"]+)"/) || [])[1];
  const childKey = /data-i18n="/.test(it.inner);
  const text = strip(it.inner);
  if (key) {
    covered++;
    ok(`HI entry exists for key "${key}"`, typeof HI[key] === "string" && HI[key].length > 0, `(${it.kind}: ${text.slice(0, 40)})`);
  } else if (childKey) {
    covered++; // translatable text is on a keyed child (e.g. button > span)
    const ck = (it.inner.match(/data-i18n="([^"]+)"/) || [])[1];
    ok(`HI entry exists for child key "${ck}"`, typeof HI[ck] === "string" && HI[ck].length > 0, `(${it.kind}: ${text.slice(0, 40)})`);
  } else if (
    (id && ALLOW_IDS.has(id)) ||
    /data-div=|data-style=|data-node=|data-rtab=|data-view=/.test(it.attrs) ||
    (id === undefined && it.kind === "h3" && /id="sankrantiYear"/.test(it.inner)) ||
    /id="sensSliderLabel"/.test(it.inner)
  ) {
    allowlisted++;
  } else {
    ok(`coverage: ${it.kind} "${text.slice(0, 50)}"`, false, "— no data-i18n and not allowlisted");
  }
}
console.log(`i18n sweep: ${items.length} static elements, ${covered} keyed, ${allowlisted} allowlisted, ${items.length - covered - allowlisted} uncovered`);
for (const b of bad) console.log("FAIL", b);
console.log(`\n== i18n-coverage: ${pass} passed, ${fail} failed ==`);
process.exit(fail ? 1 : 0);
