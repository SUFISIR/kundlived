// Item 9 — auditable yogas: evaluator unit tests + golden-chart invariant.
// The migrated (JSON-schema) rules must reproduce the legacy yogaScan
// outcomes on the golden chart for every migrated name; the only allowed
// differences are the owner's own additions (Budhaditya — new rule) and the
// owner's Gajakesari excludeCombustOrDebilitated flag, both asserted
// explicitly below rather than passing silently.
import fs from "node:fs";
import { createKundliEngine } from "../js/kundli.js";
import { computeAdvanced } from "../js/advanced.js";
import { dignityOf } from "../js/features.js";
import { evaluateYogas, factsFromChart } from "../js/yogas-eval.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };

const doc = JSON.parse(fs.readFileSync(new URL("../yogas.json", import.meta.url), "utf8"));
const rules = doc.rules;
check("13 rules in yogas.json", rules.length === 13, `${rules.length}`);
check("every rule has conditionText + source", rules.every((r) => r.conditionText && r.source && r.name));

// ---------- golden chart: evaluator vs legacy scan ----------
const engine = await createKundliEngine();
const input = { name: "Golden", year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 };
const chart = engine.computeChart(input);
const adv = computeAdvanced(engine, chart);
const facts = factsFromChart(chart, adv, dignityOf(chart));
const verdicts = Object.fromEntries(evaluateYogas(rules, facts).map((v) => [v.rule.id, v]));
const legacy = adv.yogas.found.map((y) => y.name);

const MIGRATED = {
  ruchaka: "Ruchaka Yoga", bhadra: "Bhadra Yoga", hamsa: "Hamsa Yoga", malavya: "Malavya Yoga",
  shasha: "Shasha Yoga", gajakesari: "Gajakesari Yoga", amala: "Amala Yoga", vesi: "Vesi Yoga",
  vosi: "Vosi Yoga", ubhayachara: "Ubhayachara Yoga", "chandra-mangala": "Chandra-Mangala Yoga",
};
for (const [id, legacyName] of Object.entries(MIGRATED)) {
  const inLegacy = legacy.includes(legacyName);
  const st = verdicts[id].state;
  if (id === "gajakesari") continue; // owner's new flag — asserted separately below
  check(`golden ${id} matches legacy`, (st === "triggered") === inLegacy, `eval=${st} legacy=${inLegacy}`);
}
check("golden Ruchaka triggers (invariant)", verdicts.ruchaka.state === "triggered", verdicts.ruchaka.state);
check("golden Kemadruma state matches legacy", (() => {
  const legacyState = legacy.includes("Kemadruma Yoga") ? "triggered" : legacy.some((n) => n.startsWith("Kemadruma")) ? "cancelled" : "absent";
  return verdicts.kemadruma.state === legacyState;
})(), `eval=${verdicts.kemadruma.state} legacy=${JSON.stringify(legacy.filter((n) => n.startsWith("Kemadruma")))}`);
// Gajakesari on the computed (Virgo) Moon frame: Jupiter must be in a kendra
// from the Moon for the positional condition; the owner's flag then applies.
{
  const moonSign = facts.signOf.Moon, jupSign = facts.signOf.Jupiter;
  const kendra = [1, 4, 7, 10].includes(((jupSign - moonSign + 12) % 12) + 1);
  const flagged = facts.combust.has("Jupiter") || facts.combust.has("Moon") || facts.debilitated.has("Jupiter") || facts.debilitated.has("Moon");
  const expected = !kendra ? "absent" : flagged ? "cancelled" : "triggered";
  check("golden Gajakesari per Virgo Moon + owner flag", verdicts.gajakesari.state === expected,
    `state=${verdicts.gajakesari.state} kendra=${kendra} flagged=${flagged} legacy=${legacy.includes("Gajakesari Yoga")}`);
  console.log(`Gajakesari golden: positional=${kendra} ownerFlagFires=${flagged} state=${verdicts.gajakesari.state} legacyFound=${legacy.includes("Gajakesari Yoga")}`);
  console.log(`Budhaditya golden (owner's new rule): ${verdicts.budhaditya.state}`);
}
// legacy-only item must NOT be in the JSON set
check("Dhana combinations not in JSON rules (stays legacy)", !rules.some((r) => r.id === "dhana"));

// ---------- synthetic facts: one triggering case per starter rule ----------
const base = { signOf: { Sun: 0, Moon: 3, Mars: 6, Mercury: 2, Jupiter: 8, Venus: 1, Saturn: 9, Rahu: 5, Ketu: 11 }, lagnaSign: 0, combust: new Set(), debilitated: new Set(), benefics: new Set(["Jupiter", "Venus", "Mercury", "Moon"]) };
const run = (facts) => Object.fromEntries(evaluateYogas(rules, facts).map((v) => [v.rule.id, v]));
const F = (over) => ({ ...base, signOf: { ...base.signOf, ...over.signOf }, lagnaSign: over.lagnaSign ?? base.lagnaSign, combust: over.combust ?? base.combust, debilitated: over.debilitated ?? base.debilitated, benefics: over.benefics ?? base.benefics });

check("synthetic Ruchaka", run(F({ signOf: { Mars: 9 }, lagnaSign: 6 })).ruchaka.state === "triggered"); // Mars Capricorn, 4th from Libra
check("synthetic Bhadra", run(F({ signOf: { Mercury: 2 }, lagnaSign: 2 })).bhadra.state === "triggered");
check("synthetic Hamsa", run(F({ signOf: { Jupiter: 3 }, lagnaSign: 0 })).hamsa.state === "triggered");
check("synthetic Malavya", run(F({ signOf: { Venus: 11 }, lagnaSign: 2 })).malavya.state === "triggered");
check("synthetic Shasha", run(F({ signOf: { Saturn: 6 }, lagnaSign: 6 })).shasha.state === "triggered");
check("synthetic Gajakesari", run(F({ signOf: { Moon: 5, Jupiter: 8 } })).gajakesari.state === "triggered"); // Jup 4th from Moon
check("synthetic Gajakesari cancelled by combust Jupiter", run(F({ signOf: { Moon: 5, Jupiter: 8 }, combust: new Set(["Jupiter"]) })).gajakesari.state === "cancelled");
check("synthetic Gajakesari cancelled by debilitated Moon", run(F({ signOf: { Moon: 7, Jupiter: 10 }, debilitated: new Set(["Moon"]) })).gajakesari.state === "cancelled");
check("synthetic Budhaditya", run(F({ signOf: { Sun: 4, Mercury: 4 } })).budhaditya.state === "triggered");
check("synthetic Amala", run(F({ signOf: { Venus: 9 }, lagnaSign: 0 })).amala.state === "triggered"); // Venus benefic in 10th from Aries Lagna
check("synthetic Vesi+Vosi+Ubhayachara", (() => { const v = run(F({ signOf: { Sun: 0, Mars: 1, Saturn: 11, Moon: 6 } })); return v.vesi.state === "triggered" && v.vosi.state === "triggered" && v.ubhayachara.state === "triggered"; })());
check("synthetic Vesi blocked when Moon is the occupant", run(F({ signOf: { Sun: 0, Moon: 1 } })).vesi.state === "absent");
check("synthetic Chandra-Mangala", run(F({ signOf: { Moon: 2, Mars: 2 } }))["chandra-mangala"].state === "triggered");

// Kemadruma: Moon isolated, nothing in kendras from Moon (signs 0,3,6,9) or Lagna 1 (signs 1,4,7,10) -> triggered
check("synthetic Kemadruma triggered", run(F({ signOf: { Moon: 0, Mars: 5, Mercury: 8, Jupiter: 5, Venus: 8, Saturn: 5, Sun: 8 }, lagnaSign: 1 })).kemadruma.state === "triggered");
// Kemadruma cancellation: Moon isolated but Jupiter in kendra from Moon -> cancelled, with explicit bhanga facts
{
  const v = run(F({ signOf: { Moon: 0, Mars: 5, Mercury: 8, Jupiter: 3, Venus: 8, Saturn: 5, Sun: 8 }, lagnaSign: 1 }));
  check("synthetic Kemadruma cancelled (bhanga shown)", v.kemadruma.state === "cancelled" && v.kemadruma.cancelFacts.length > 0, JSON.stringify(v.kemadruma));
}
// Kemadruma absent when a graha sits beside the Moon
check("synthetic Kemadruma absent (Mars beside Moon)", run(F({ signOf: { Moon: 0, Mars: 1 } })).kemadruma.state === "absent");

console.log(`verify-yogas: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
