// Phase D — Languages (Marathi + Tamil, dictionary-first).
// Guards: (1) full key parity of the mr/ta UI dictionaries against the
// Hindi dictionary (the reference set), (2) every data-i18n key used in
// index.html exists in mr and ta, (3) the term dictionaries (grahas,
// rashis, nakshatras, tithis, yogas, karanas, varas, months, festivals,
// traditional months) are complete and in the right scripts, (4) the
// audit-note strings exist for mr/ta, (5) the Moon-transit themes exist
// for mr/ta, (6) the language menu + Tamil fonts are wired in the page.
import { readFileSync } from "node:fs";
import {
  HI, MR, TA, LANGS, STRINGS,
  SIGNS_BY_LANG, PLANETS_BY_LANG, NAKSHATRAS_BY_LANG,
  TITHI_BY_LANG, PAKSHA_BY_LANG, YOGA_BY_LANG, KARANA_BY_LANG,
  VARA_BY_LANG, MONTHS_BY_LANG, TRAD_MONTHS, FESTIVAL_BY_LANG,
} from "../js/i18n.js";
import { auditNoteText } from "../js/reconcile.js";
import { MOON_TRANSIT_THEMES_BY_LANG } from "../js/daily.js";

let pass = 0, fail = 0;
const bad = [];
const ok = (name, cond, detail = "") => { if (cond) pass++; else { fail++; bad.push(name + (detail ? ` — ${detail}` : "")); } };

// ---- registry ----
ok("LANGS registers en/hi/mr/ta", ["en", "hi", "mr", "ta"].every((l) => LANGS[l] && LANGS[l].html));
ok("STRINGS maps hi/mr/ta dictionaries", STRINGS.hi === HI && STRINGS.mr === MR && STRINGS.ta === TA);

// ---- key parity: mr/ta cover every Hindi key, non-empty ----
const hiKeys = Object.keys(HI);
for (const [name, dict] of [["MR", MR], ["TA", TA]]) {
  const missing = hiKeys.filter((k) => typeof dict[k] !== "string" || dict[k].trim() === "");
  ok(`${name} covers all ${hiKeys.length} HI keys`, missing.length === 0, missing.slice(0, 8).join(","));
}
for (const k of ["langNote", "methodLangNote"]) {
  ok(`honesty keys present in hi/mr/ta (${k})`, [HI, MR, TA].every((d) => typeof d[k] === "string" && d[k].length > 20));
}
ok("langMenuLbl present in hi/mr/ta", [HI, MR, TA].every((d) => typeof d.langMenuLbl === "string" && d.langMenuLbl.length > 0));

// ---- static sweep: every data-i18n key in index.html exists in mr/ta ----
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const htmlKeys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
for (const [name, dict] of [["MR", MR], ["TA", TA]]) {
  const missing = htmlKeys.filter((k) => typeof dict[k] !== "string" || dict[k].trim() === "");
  ok(`${name} covers all ${htmlKeys.length} data-i18n keys in index.html`, missing.length === 0, missing.slice(0, 8).join(","));
}

// ---- script guards: TA values carry Tamil script, MR values Devanagari ----
const TAMIL = /[\u0B80-\u0BFF]/, DEVA = /[\u0900-\u097F]/;
const hasLetters = (v) => /[\p{L}]/u.test(v);
for (const [name, dict, re] of [["TA", TA, TAMIL], ["MR", MR, DEVA]]) {
  const wrong = Object.entries(dict).filter(([, v]) => hasLetters(v) && !re.test(v)).map(([k]) => k);
  ok(`${name} values are in the right script`, wrong.length === 0, wrong.slice(0, 8).join(","));
}

// ---- term dictionaries ----
for (const l of ["mr", "ta"]) {
  ok(`${l} signs = 12`, SIGNS_BY_LANG[l].length === 12);
  ok(`${l} planets = 10 name-keyed entries`,
    Object.keys(PLANETS_BY_LANG[l]).length === 10 &&
    ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu", "Lagna"].every((p) => PLANETS_BY_LANG[l][p]));
  ok(`${l} nakshatras = 27`, NAKSHATRAS_BY_LANG[l].length === 27);
  ok(`${l} tithis = 30`, TITHI_BY_LANG[l].length === 30);
  ok(`${l} yogas = 27`, YOGA_BY_LANG[l].length === 27);
  ok(`${l} karanas = 11`, Object.keys(KARANA_BY_LANG[l]).length === 11);
  ok(`${l} varas = 7`, VARA_BY_LANG[l].length === 7);
  ok(`${l} months = 12`, MONTHS_BY_LANG[l].length === 12);
  ok(`${l} paksha pair`, PAKSHA_BY_LANG[l].Shukla && PAKSHA_BY_LANG[l].Krishna);
  const festIds = Object.keys(FESTIVAL_BY_LANG.hi);
  ok(`${l} festival names cover all ${festIds.length} festival ids`,
    festIds.every((id) => typeof FESTIVAL_BY_LANG[l][id] === "string" && FESTIVAL_BY_LANG[l][id].length > 0),
    festIds.filter((id) => !FESTIVAL_BY_LANG[l][id]).join(","));
}
ok("traditional months: mr 12 + ta 12", TRAD_MONTHS.mr.length === 12 && TRAD_MONTHS.ta.length === 12);
const festSrc = readFileSync(new URL("../js/festivals.js", import.meta.url), "utf8");
ok("festival dictionary ids all exist in festivals.js",
  Object.keys(FESTIVAL_BY_LANG.hi).every((id) => festSrc.includes(`id: "${id}"`)) &&
  Object.keys(FESTIVAL_BY_LANG.hi).length === 15);
ok("anchors: TA Aries/Aswini/Chithirai", SIGNS_BY_LANG.ta[0] === "மேஷம்" && NAKSHATRAS_BY_LANG.ta[0] === "அஸ்வினி" && TRAD_MONTHS.ta[0] === "சித்திரை");
ok("anchors: MR Tula/Mars/Chaitra", SIGNS_BY_LANG.mr[6] === "तूळ" && PLANETS_BY_LANG.mr.Mars === "मंगळ" && TRAD_MONTHS.mr[0] === "चैत्र");
ok("anchors: TA tithi Purnima/Amavasya", TITHI_BY_LANG.ta[14] === "பௌர்ணமி" && TITHI_BY_LANG.ta[29] === "அமாவாசை");
ok("anchors: MR Sunday/Monday vara", VARA_BY_LANG.mr[0] === "रविवार" && VARA_BY_LANG.ta[1] === "திங்கள்");

// ---- audit notes in mr/ta ----
ok("audit note mr (off state) is Marathi", DEVA.test(auditNoteText(null, false, "mr").text));
ok("audit note ta (asleep state) is Tamil", TAMIL.test(auditNoteText(null, true, "ta").text));
ok("audit note mr matched keeps the locked marker", auditNoteText({ state: "matched" }, true, "mr").text.includes("matched ✓"));
ok("audit note ta delta renders parts", auditNoteText({ state: "delta", diffs: [{ name: "Moon", diff: 0.5 }] }, true, "ta").text.includes("Moon"));

// ---- daily themes in mr/ta ----
ok("Moon transit themes: mr/ta 12 each",
  MOON_TRANSIT_THEMES_BY_LANG.mr.length === 12 && MOON_TRANSIT_THEMES_BY_LANG.ta.length === 12 &&
  TAMIL.test(MOON_TRANSIT_THEMES_BY_LANG.ta[0]) && DEVA.test(MOON_TRANSIT_THEMES_BY_LANG.mr[0]));

// ---- page wiring ----
ok("index.html: four language choices in the menu",
  ["en", "hi", "mr", "ta"].every((l) => html.includes(`data-lang="${l}"`)));
ok("index.html: Tamil fonts in the font pipeline",
  html.includes("Noto+Sans+Tamil") && html.includes("Noto+Serif+Tamil"));
ok("index.html: Method language note present", html.includes('data-i18n="methodLangNote"'));
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
ok("app.js: setLang + STRINGS-driven applyLang + kv-lang persistence",
  app.includes("function setLang(") && app.includes("STRINGS[lang]") && app.includes('"kv-lang"'));
ok("app.js: tx() four-way picker defined", app.includes("const tx = (en, hi, mr, ta)"));
ok("app.js: no leftover binary lang ternaries on string literals",
  !/lang === "hi" \? "/.test(app.replace(/const hi\w? = lang === "hi";/g, "")));
ok("app.js: no references to the retired HI-only name arrays",
  !/\b(NAKSHATRAS_HI|SIGNS_HI|PLANETS_HI|MONTHS_HI)\b/.test(app));

console.log(`verify-phaseD: ${pass} passed, ${fail} failed`);
for (const b of bad) console.log("  FAIL:", b);
process.exit(fail ? 1 : 0);
