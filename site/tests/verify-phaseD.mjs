// Languages — English + Hindi only (owner spec change 2026-12-28:
// Marathi and Tamil removed; this suite previously guarded MR/TA
// parity and now guards the EN/HI spec with the same rigour).
// Guards: (1) the registry offers exactly en/hi, (2) every data-i18n
// key used in index.html exists in the Hindi dictionary, (3) the Hindi
// term dictionaries are complete and in Devanagari, (4) audit-note
// strings exist for hi, (5) Moon-transit themes exist for hi,
// (6) the language menu offers only English/Hindi, no Tamil fonts
// remain, and retired MR/TA routes redirect to English.
import { readFileSync, existsSync } from "node:fs";
import {
  HI, LANGS, STRINGS,
  SIGNS_BY_LANG, PLANETS_BY_LANG, NAKSHATRAS_BY_LANG,
  TITHI_BY_LANG, PAKSHA_BY_LANG, YOGA_BY_LANG, KARANA_BY_LANG,
  VARA_BY_LANG, MONTHS_BY_LANG, FESTIVAL_BY_LANG,
} from "../js/i18n.js";
import { auditNoteText } from "../js/reconcile.js";
import { MOON_TRANSIT_THEMES_BY_LANG } from "../js/daily.js";

let pass = 0, fail = 0;
const bad = [];
const ok = (name, cond, detail = "") => { if (cond) pass++; else { fail++; bad.push(name + (detail ? ` — ${detail}` : "")); } };

ok("LANGS registers exactly en/hi",
  Object.keys(LANGS).sort().join(",") === "en,hi" && LANGS.en.html === "en" && LANGS.hi.html === "hi");
ok("STRINGS maps only the Hindi dictionary", STRINGS.hi === HI && Object.keys(STRINGS).length === 1);
for (const k of ["langNote", "methodLangNote"]) {
  ok(`honesty key present in hi (${k})`, typeof HI[k] === "string" && HI[k].length > 20);
}
ok("langMenuLbl present in hi", typeof HI.langMenuLbl === "string" && HI.langMenuLbl.length > 0);

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const htmlKeys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
{
  const missing = htmlKeys.filter((k) => typeof HI[k] !== "string" || HI[k].trim() === "");
  ok(`HI covers all ${htmlKeys.length} data-i18n keys in index.html`, missing.length === 0, missing.slice(0, 8).join(","));
}

const DEVA = /[\u0900-\u097F]/;
const hasLetters = (v) => /[\p{L}]/u.test(v);
{
  const wrong = Object.entries(HI).filter(([, v]) => hasLetters(v) && !DEVA.test(v)).map(([k]) => k);
  ok("HI values are in Devanagari", wrong.length === 0, wrong.slice(0, 8).join(","));
}

ok("hi signs = 12", SIGNS_BY_LANG.hi.length === 12);
ok("hi planets = 10 name-keyed entries",
  Object.keys(PLANETS_BY_LANG.hi).length === 10 &&
  ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu", "Lagna"].every((p) => PLANETS_BY_LANG.hi[p]));
ok("hi nakshatras = 27", NAKSHATRAS_BY_LANG.hi.length === 27);
ok("hi tithis = 30", TITHI_BY_LANG.hi.length === 30);
ok("hi yogas = 27", YOGA_BY_LANG.hi.length === 27);
ok("hi karanas = 11", Object.keys(KARANA_BY_LANG.hi).length === 11);
ok("hi varas = 7", VARA_BY_LANG.hi.length === 7);
ok("hi months = 12", MONTHS_BY_LANG.hi.length === 12);
ok("hi paksha pair", PAKSHA_BY_LANG.hi.Shukla && PAKSHA_BY_LANG.hi.Krishna);
ok("no mr/ta term dictionaries remain",
  [SIGNS_BY_LANG, PLANETS_BY_LANG, NAKSHATRAS_BY_LANG, TITHI_BY_LANG, YOGA_BY_LANG,
   KARANA_BY_LANG, VARA_BY_LANG, MONTHS_BY_LANG, FESTIVAL_BY_LANG]
    .every((d) => !("mr" in d) && !("ta" in d)));
const festSrc = readFileSync(new URL("../js/festivals.js", import.meta.url), "utf8");
ok("festival dictionary ids all exist in festivals.js",
  Object.keys(FESTIVAL_BY_LANG.hi).every((id) => festSrc.includes(`id: "${id}"`)) &&
  Object.keys(FESTIVAL_BY_LANG.hi).length === 15);
ok("anchors: HI Aries/Ashwini", SIGNS_BY_LANG.hi[0] === "मेष" && NAKSHATRAS_BY_LANG.hi[0] === "अश्विनी");
ok("anchors: HI tithi Purnima/Amavasya", TITHI_BY_LANG.hi[14] === "पूर्णिमा" && TITHI_BY_LANG.hi[29] === "अमावस्या");
ok("anchors: HI Sunday/Monday vara", VARA_BY_LANG.hi[0] === "रविवार" && VARA_BY_LANG.hi[1] === "सोमवार");

ok("audit note hi (off state) is Hindi", DEVA.test(auditNoteText(null, false, "hi").text));
ok("audit note hi matched keeps the locked marker", auditNoteText({ state: "matched" }, true, "hi").text.includes("matched ✓"));
ok("audit note hi delta renders parts", auditNoteText({ state: "delta", diffs: [{ name: "Moon", diff: 0.5 }] }, true, "hi").text.includes("Moon"));

ok("Moon transit themes: hi 12, no mr/ta",
  MOON_TRANSIT_THEMES_BY_LANG.hi.length === 12 && DEVA.test(MOON_TRANSIT_THEMES_BY_LANG.hi[0]) &&
  !("mr" in MOON_TRANSIT_THEMES_BY_LANG) && !("ta" in MOON_TRANSIT_THEMES_BY_LANG));

ok("index.html: language menu offers only en/hi",
  html.includes('data-lang="en"') && html.includes('data-lang="hi"') &&
  !html.includes('data-lang="mr"') && !html.includes('data-lang="ta"'));
ok("index.html: hreflang en/hi/x-default only",
  html.includes('hreflang="en"') && html.includes('hreflang="hi"') && html.includes('hreflang="x-default"') &&
  !html.includes('hreflang="mr"') && !html.includes('hreflang="ta"'));
ok("index.html: no Tamil fonts in the font pipeline",
  !html.includes("Noto+Sans+Tamil") && !html.includes("Noto+Serif+Tamil") && html.includes("Noto+Sans+Devanagari"));
ok("index.html: Method language note present", html.includes('data-i18n="methodLangNote"'));
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
ok("app.js: setLang + STRINGS-driven applyLang + kv-lang persistence",
  app.includes("function setLang(") && app.includes("STRINGS[lang]") && app.includes('"kv-lang"'));
ok("app.js: tx() two-way EN/HI picker defined", app.includes("const tx = (en, hi)"));
ok("app.js: retired language choice is cleared, not applied",
  app.includes('localStorage.removeItem("kv-lang")'));
ok("app.js: no leftover binary lang ternaries on string literals",
  !/lang === "hi" \? "/.test(app.replace(/const hi\w? = lang === "hi";/g, "")));
ok("app.js: no references to the retired HI-only name arrays",
  !/\b(NAKSHATRAS_HI|SIGNS_HI|PLANETS_HI|MONTHS_HI)\b/.test(app));

ok("site/mr and site/ta trees are removed",
  !existsSync(new URL("../mr/", import.meta.url)) && !existsSync(new URL("../ta/", import.meta.url)));
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");
ok("_redirects sends /mr/ and /ta/ to English equivalents",
  redirects.includes("/mr/rashifal/daily/:sign/ /rashifal/daily/:sign/ 301") &&
  redirects.includes("/mr/ / 301") && redirects.includes("/ta/ / 301"));

console.log(`verify-phaseD: ${pass} passed, ${fail} failed`);
for (const b of bad) console.log("  FAIL:", b);
process.exit(fail ? 1 : 0);
