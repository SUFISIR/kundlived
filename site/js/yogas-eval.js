// KundliVed — generic evaluator for the auditable yoga rules (yogas.json).
// Pure logic, no DOM: facts in, per-rule verdicts out. A verdict is
// "triggered", "cancelled" (base conditions met but a cancellation / the
// excludeCombustOrDebilitated flag fired) or "absent". Only triggered and
// cancelled rules are displayed, each with the rule's condition text, the
// chart facts that satisfied it, and the classical source string.
//
// facts = {
//   signOf: { Sun: 0..11, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu },
//   lagnaSign: 0..11,
//   combust: Set/array of planet names,
//   debilitated: Set/array of planet names,
//   benefics: Set/array of planet names,
// }

export const SIGN_NAMES_Y = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const GRAHAS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const mod12 = (n) => ((n % 12) + 12) % 12;
const houseFrom = (fromSign, sign) => mod12(sign - fromSign) + 1;

function refSign(facts, ref) {
  return ref === "Lagna" ? facts.lagnaSign : facts.signOf[ref];
}

function evalCondition(cond, facts, verdicts) {
  switch (cond.type) {
    case "planetInSigns": {
      const sign = facts.signOf[cond.planet];
      const ok = cond.signs.some((s) => SIGN_NAMES_Y.indexOf(s) === sign);
      return { ok, fact: `${cond.planet} is in ${SIGN_NAMES_Y[sign]}` };
    }
    case "houseFrom": {
      const from = refSign(facts, cond.from);
      const h = houseFrom(from, facts.signOf[cond.planet]);
      return { ok: cond.houses.includes(h), fact: `${cond.planet} is in house ${h} from ${cond.from}` };
    }
    case "conjunct": {
      const [a, b] = cond.planets;
      const ok = facts.signOf[a] === facts.signOf[b];
      return { ok, fact: `${a} and ${b} are ${ok ? "together in" : "in different signs ("} ${SIGN_NAMES_Y[facts.signOf[a]]}${ok ? "" : ` and ${SIGN_NAMES_Y[facts.signOf[b]]})`}` };
    }
    case "noGrahaInZone": {
      const base = refSign(facts, cond.of);
      const zone = cond.offsets.map((o) => mod12(base + o));
      const present = cond.counted.filter((p) => zone.includes(facts.signOf[p]));
      return { ok: present.length === 0, fact: present.length === 0 ? `No graha is in ${zone.map((z) => SIGN_NAMES_Y[z]).join(", ")} (the ${cond.of} sign and its neighbours)` : `${present.join(", ")} beside/with the ${cond.of}` };
    }
    case "anyInHousesFrom": {
      const from = refSign(facts, cond.from);
      const cands = cond.candidates === "benefics" ? [...facts.benefics] : cond.candidates;
      const hits = cands.filter((p) => cond.houses.includes(houseFrom(from, facts.signOf[p])));
      return { ok: hits.length > 0, fact: hits.length ? `${hits.join(", ")} in a ${cond.houses.join("/")}-house position from ${cond.from}` : `No candidate graha in the stated houses from ${cond.from}`, hits };
    }
    case "relativeOccupancy": {
      const target = mod12(refSign(facts, cond.from) + cond.offset);
      const occupants = GRAHAS.filter((p) => p !== cond.from && facts.signOf[p] === target);
      const excludedPresent = (cond.mustExclude || []).filter((p) => occupants.includes(p));
      const ok = occupants.length >= (cond.minOccupants || 1) && excludedPresent.length === 0;
      return { ok, fact: occupants.length ? `${occupants.join(", ")} in ${SIGN_NAMES_Y[target]} (${cond.offset > 0 ? "2nd" : "12th"} from the ${cond.from})${excludedPresent.length ? ` — but ${excludedPresent.join(", ")} is also there` : ""}` : `${SIGN_NAMES_Y[target]} is empty` };
    }
    case "ruleTriggered": {
      const v = verdicts[cond.rule];
      return { ok: !!v && v.state === "triggered", fact: `${cond.rule} ${v ? (v.state === "triggered" ? "stands" : "does not stand") : "not evaluated"}` };
    }
    default:
      return { ok: false, fact: `unknown condition type ${cond.type}` };
  }
}

function evalGroup(conds, facts, verdicts) {
  const factsOut = [];
  let ok = true;
  for (const c of conds) {
    const r = evalCondition(c, facts, verdicts);
    factsOut.push(r.fact);
    if (!r.ok) ok = false;
  }
  return { ok, facts: factsOut };
}

export function evaluateYogas(rules, facts) {
  const verdicts = {};
  const order = [];
  for (const rule of rules) {
    let base;
    if (rule.all) base = evalGroup(rule.all, facts, verdicts);
    else if (rule.anyOf) {
      base = { ok: false, facts: [] };
      for (const group of rule.anyOf) {
        const g = evalGroup(group, facts, verdicts);
        if (g.ok) { base = g; break; }
        base.facts.push(...g.facts);
      }
    } else base = { ok: false, facts: [] };

    let state = base.ok ? "triggered" : "absent";
    const cancelFacts = [];
    if (base.ok && rule.cancellation) {
      for (const group of [rule.cancellation.any || []]) {
        for (const c of group) {
          const r = evalCondition(c, facts, verdicts);
          if (r.ok) { state = "cancelled"; cancelFacts.push(r.fact); }
        }
      }
    }
    if (base.ok && rule.flags && rule.flags.excludeCombustOrDebilitated) {
      for (const p of rule.flags.excludeCombustOrDebilitated) {
        if (facts.combust.has(p)) { state = "cancelled"; cancelFacts.push(`${p} is combust (within the classical orb of the Sun)`); }
        if (facts.debilitated.has(p)) { state = "cancelled"; cancelFacts.push(`${p} is debilitated (in its debilitation sign)`); }
      }
    }
    verdicts[rule.id] = { rule, state, facts: base.facts, cancelFacts };
    order.push(rule.id);
  }
  return order.map((id) => verdicts[id]);
}

// Build the facts object from a computed chart + advanced pack, using the
// site's own combust list and dignity table (single source of truth).
export function factsFromChart(chart, adv, dignity) {
  const signOf = {};
  for (const g of chart.grahas) signOf[g.name] = g.sign;
  const PN = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
  const combust = new Set((adv.combust || []).map((i) => PN[i]));
  const debilitated = new Set(Object.entries(dignity || {}).filter(([, d]) => d.label && d.label.startsWith("Debilitated")).map(([n]) => n));
  const benefics = new Set((adv.benefics || []).map((i) => PN[i]));
  return { signOf, lagnaSign: chart.lagna.sign, combust, debilitated, benefics };
}
