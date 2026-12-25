// KundliVed — Phase 2B: expanded yogas, profession panel, Dashakoota
// (South Indian 10 porutham) and a Muhurta activity layer.
//
// Pure logic, no DOM, no ephemeris: chart/day facts in, auditable
// verdicts out. Every result carries the evidence that fired it and a
// classical source string. Rules are implemented in our own words from
// the 2026-12-24 deep-read report
// (research_notes/kundlived-more-solid-works-20261224/report.md, items
// 6, 7, 9, 10); where texts disagree the chosen variant is declared in
// the evidence/source text instead of being hidden.
//
// Chart input is either a computeChart() result
//   { lagna: { sign, abs, d9Sign }, grahas: [{ name, sign, abs, house, d9Sign }] }
// or a synthetic facts object
//   { lagnaSign, signOf: { Sun: 0..11, ... }, absOf?, d9SignOf? }
// Whole-sign houses throughout (site convention). No death, longevity,
// medical or guaranteed-outcome interpretation is produced anywhere in
// this module: patterns and classical indications only.

export const SOURCES = {
  parivartana: "Phaladeepika VI.32-34 (66 exchanges: 28 Maha / 8 Khala / 30 Dainya)",
  adhi: "BPHS 37.5; Phaladeepika VI (Adhi from Moon and from Lagna, graded)",
  kartari: "Phaladeepika VI (Shubha/Papa Kartari pairs)",
  mahapurushaMoon: "Phaladeepika VI.4 (Mahapurusha counted from Moon as well as Lagna)",
  lunar: "BPHS 37.7-10 (Sunapha / Anapha / Durudhura / Kemadruma)",
  saraswati: "Phaladeepika VI.26 (Saraswati)",
  lakshmi: "Phaladeepika VI.21 (Lakshmi; four forms exist in four texts — this form declared)",
  nabhasa: "BPHS 35; Brihat Jataka XII (Nabhasa yogas, whole-sign)",
  bhavaYoga: "Phaladeepika VI (bhava-yogas; Harsha/Sarala/Vimala here are NOT the modern Vipareeta definitions)",
  profession: "Brihat Jataka X.1-4; Phaladeepika V.1-9",
  dashakoota: "Kalaprakasika XIII (Dashakoota / 10 porutham)",
  muhurtaGroups: "Muhurta Chintamani ch.2 (seven nakshatra groups and their work lists)",
  muhurtaTrade: "Muhurta Chintamani 2.16-17 (buying, selling, shop opening)",
  grihaPravesh: "Muhurta Chintamani 13.1-6 (Grihapravesha, incl. old-house exception 13.2)",
  panchaka: "Panchaka formula + per-event exceptions as summarised from Raman in the 2026-12-24 report (formula variant declared)",
};

export const NABHASA_NOTE =
  "Nabhasa patterns are reported as geometry only, with no life/death interpretation. " +
  "Varahamihira himself objected that some Nabhasa forms (Vajra/Yava) cannot actually occur " +
  "given planetary motion — a built-in honesty note for the whole family. Whole-sign counting declared. " +
  "Sankhya (count) forms are classically suppressed when another Nabhasa form is present; " +
  "this module checks only the Ashraya + Sankhya subset, so suppression is judged within that subset.";

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const NAKS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"];
const SIGN_LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const SEVEN = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const NINE = [...SEVEN, "Rahu", "Ketu"];
const OWN = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10] };
const EXALT = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };
const BENEFICS = ["Jupiter", "Venus", "Mercury"]; // natural benefics, Moon excluded (waxing/waning not in facts) — declared
const MALEFICS = ["Sun", "Mars", "Saturn", "Rahu", "Ketu"];
const mod12 = (n) => ((n % 12) + 12) % 12;
const houseFrom = (fromSign, sign) => mod12(sign - fromSign) + 1;
const lordOfHouse = (lagnaSign, house) => SIGN_LORDS[mod12(lagnaSign + house - 1)];
const signOfHouse = (lagnaSign, house) => mod12(lagnaSign + house - 1);

function navamsaSignOf(abs) {
  const a = ((abs % 360) + 360) % 360;
  const sign = Math.floor(a / 30);
  const part = Math.floor((a % 30) / (30 / 9));
  const modality = sign % 3;
  const start = modality === 0 ? sign : modality === 1 ? (sign + 8) % 12 : (sign + 4) % 12;
  return (start + part) % 12;
}

// Normalise both accepted chart shapes to
// { lagnaSign, signOf, absOf, d9SignOf } (absOf/d9SignOf may be partial).
function normalizeChart(chart) {
  if (!chart) throw new Error("phase2b: chart required");
  if (Array.isArray(chart.grahas) && chart.lagna) {
    const signOf = {}, absOf = {}, d9SignOf = {};
    for (const g of chart.grahas) {
      signOf[g.name] = g.sign;
      if (typeof g.abs === "number") absOf[g.name] = g.abs;
      if (typeof g.d9Sign === "number") d9SignOf[g.name] = g.d9Sign;
      else if (typeof g.abs === "number") d9SignOf[g.name] = navamsaSignOf(g.abs);
    }
    return { lagnaSign: chart.lagna.sign, signOf, absOf, d9SignOf };
  }
  if (chart.signOf && typeof chart.lagnaSign === "number") {
    const absOf = chart.absOf || {};
    const d9SignOf = { ...(chart.d9SignOf || {}) };
    for (const p of NINE) {
      if (d9SignOf[p] === undefined && typeof absOf[p] === "number") d9SignOf[p] = navamsaSignOf(absOf[p]);
    }
    return { lagnaSign: chart.lagnaSign, signOf: chart.signOf, absOf, d9SignOf };
  }
  throw new Error("phase2b: chart must be a computeChart() result or { lagnaSign, signOf }");
}

function requireGrahas(c, names) {
  for (const n of names) {
    if (typeof c.signOf[n] !== "number") throw new Error(`phase2b: signOf.${n} required`);
  }
}

// Whole-sign graha aspects: every graha aspects the 7th sign from itself;
// Mars also 4/8, Jupiter 5/9, Saturn 3/10.
function aspectsSign(c, planet, targetSign) {
  const h = houseFrom(c.signOf[planet], targetSign);
  if (h === 7) return true;
  if (planet === "Mars" && (h === 4 || h === 8)) return true;
  if (planet === "Jupiter" && (h === 5 || h === 9)) return true;
  if (planet === "Saturn" && (h === 3 || h === 10)) return true;
  return false;
}

// ---------------------------------------------------------------- yogas

export function expandedYogas(chart) {
  const c = normalizeChart(chart);
  requireGrahas(c, NINE);
  const L = c.lagnaSign;
  const out = [];
  const push = (id, name, present, evidence, source, extra = {}) =>
    out.push({ id, name, present: !!present, evidence, source, ...extra });

  // 1. Parivartana (sign exchange between two of the seven lords).
  // Classification pinned by the classical counts 28/8/30 of 66 house
  // pairs: Dainya = a dusthana (6/8/12) is one of the two houses
  // (30 pairs), Khala = the 3rd house is involved and no dusthana is
  // (8 pairs), Maha = the remaining 28 pairs.
  const exchanges = [];
  for (let i = 0; i < SEVEN.length; i++) {
    for (let j = i + 1; j < SEVEN.length; j++) {
      const a = SEVEN[i], b = SEVEN[j];
      if (SIGN_LORDS[c.signOf[a]] === b && SIGN_LORDS[c.signOf[b]] === a) {
        const ha = houseFrom(L, c.signOf[a]);
        const hb = houseFrom(L, c.signOf[b]);
        const houses = [ha, hb];
        const cls = houses.some((h) => [6, 8, 12].includes(h)) ? "Dainya"
          : houses.includes(3) ? "Khala" : "Maha";
        exchanges.push({ a, b, ha, hb, cls });
      }
    }
  }
  if (exchanges.length === 0) {
    push("parivartana", "Parivartana Yoga", false,
      "No two of Sun–Saturn occupy each other's signs.", SOURCES.parivartana);
  }
  for (const e of exchanges) {
    push(`parivartana-${e.a}-${e.b}`.toLowerCase(),
      `${e.cls} Parivartana Yoga (${e.a}–${e.b})`, true,
      `${e.a} is in ${SIGNS[c.signOf[e.a]]} (house ${e.ha}, ruled by ${e.b}) and ${e.b} is in ${SIGNS[c.signOf[e.b]]} (house ${e.hb}, ruled by ${e.a}) — a sign exchange between houses ${e.ha} and ${e.hb}, classed ${e.cls} (Dainya if 6/8/12 involved, Khala if the 3rd is involved without a dusthana, otherwise Maha).`,
      SOURCES.parivartana, { classification: e.cls, houses: [e.ha, e.hb] });
  }

  // 2. Adhi yoga, from Moon and from Lagna. Declared strict reading:
  // each of the 6th, 7th and 8th signs from the reference holds at
  // least one natural benefic (Jupiter/Venus/Mercury; Moon excluded
  // because waxing/waning is not part of the facts). The count of
  // occupied houses is always shown, so a partial pattern is visible.
  for (const [refName, refSign] of [["Moon", c.signOf.Moon], ["Lagna", L]]) {
    const per = [6, 7, 8].map((h) => {
      const s = signOfHouse(refSign, h);
      return { h, s, who: BENEFICS.filter((p) => c.signOf[p] === s) };
    });
    const occupied = per.filter((x) => x.who.length > 0).length;
    push(`adhi-from-${refName.toLowerCase()}`, `Adhi Yoga (from ${refName})`,
      occupied === 3,
      per.map((x) => `${x.h}th from ${refName} (${SIGNS[x.s]}): ${x.who.join(", ") || "no natural benefic"}`).join("; ") +
      `. Benefics occupy ${occupied} of the 6/7/8 houses (strict reading requires all three; Jupiter/Venus/Mercury counted, Moon excluded as declared).`,
      SOURCES.adhi, { grade: occupied });
  }

  // 3. Kartari (flanking) from Lagna and from Moon.
  for (const [refName, refSign] of [["Lagna", L], ["Moon", c.signOf.Moon]]) {
    const s2 = signOfHouse(refSign, 2), s12 = signOfHouse(refSign, 12);
    for (const [kind, set] of [["Shubha", BENEFICS], ["Papa", MALEFICS]]) {
      const in2 = set.filter((p) => c.signOf[p] === s2);
      const in12 = set.filter((p) => c.signOf[p] === s12);
      push(`${kind.toLowerCase()}-kartari-${refName.toLowerCase()}`,
        `${kind} Kartari Yoga (${refName} flanked)`,
        in2.length > 0 && in12.length > 0,
        `2nd from ${refName} (${SIGNS[s2]}): ${in2.join(", ") || "no " + kind.toLowerCase() + " graha"}; 12th from ${refName} (${SIGNS[s12]}): ${in12.join(", ") || "no " + kind.toLowerCase() + " graha"}. Benefics counted: Jupiter/Venus/Mercury; malefics: Sun/Mars/Saturn/Rahu/Ketu (declared).`,
        SOURCES.kartari);
    }
  }

  // 4. Mahapurusha counted from the Moon (the existing 13-rule set
  // counts them from Lagna only).
  const MAHA = [
    ["Mars", "Ruchaka"], ["Mercury", "Bhadra"], ["Jupiter", "Hamsa"],
    ["Venus", "Malavya"], ["Saturn", "Shasha"],
  ];
  for (const [p, name] of MAHA) {
    const s = c.signOf[p];
    const dignified = OWN[p].includes(s) || EXALT[p] === s;
    const hMoon = houseFrom(c.signOf.Moon, s);
    const kendra = [1, 4, 7, 10].includes(hMoon);
    push(`${name.toLowerCase()}-from-moon`, `${name} Yoga (Mahapurusha from Moon)`,
      dignified && kendra,
      `${p} is in ${SIGNS[s]} (${OWN[p].includes(s) ? "own sign" : EXALT[p] === s ? "exaltation sign" : "neither own nor exaltation sign"}), house ${hMoon} from the Moon${kendra ? " (a kendra)" : " (not a kendra)"}.`,
      SOURCES.mahapurushaMoon);
  }

  // 5. Lunar set: Sunapha / Anapha / Durudhura / Kemadruma check.
  // Counted grahas: the five tara grahas (Mars–Saturn); Sun excluded
  // classically, nodes excluded by declaration. Naming is exclusive:
  // both sides occupied is Durudhura, not Sunapha+Anapha together.
  const tara = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
  const s2m = signOfHouse(c.signOf.Moon, 2), s12m = signOfHouse(c.signOf.Moon, 12);
  const occ2 = tara.filter((p) => c.signOf[p] === s2m);
  const occ12 = tara.filter((p) => c.signOf[p] === s12m);
  const withMoon = tara.filter((p) => c.signOf[p] === c.signOf.Moon);
  const lunarEvidence =
    `2nd from Moon (${SIGNS[s2m]}): ${occ2.join(", ") || "empty"}; 12th from Moon (${SIGNS[s12m]}): ${occ12.join(", ") || "empty"}; with the Moon: ${withMoon.join(", ") || "none"}. Counted grahas Mars–Saturn (Sun and nodes excluded, declared); naming is exclusive — both sides occupied is Durudhura.`;
  push("sunapha", "Sunapha Yoga", occ2.length > 0 && occ12.length === 0, lunarEvidence, SOURCES.lunar);
  push("anapha", "Anapha Yoga", occ12.length > 0 && occ2.length === 0, lunarEvidence, SOURCES.lunar);
  push("durudhura", "Durudhura Yoga", occ2.length > 0 && occ12.length > 0, lunarEvidence, SOURCES.lunar);
  push("kemadruma-check", "Kemadruma (check)",
    occ2.length === 0 && occ12.length === 0 && withMoon.length === 0,
    lunarEvidence + " Kemadruma check is positive only when both neighbouring signs and the Moon's own sign are empty of counted grahas; classical cancellations (e.g. a graha in a kendra from Moon/Lagna) are evaluated in the existing yoga panel, not re-decided here.",
    SOURCES.lunar);

  // 6. Saraswati: Jupiter, Venus, Mercury in kendra/trikona/2nd from
  // Lagna, with Jupiter in own/exaltation/friendly sign (friends of
  // Jupiter: Sun, Moon, Mars → Leo, Cancer, Aries, Scorpio).
  {
    const trio = ["Jupiter", "Venus", "Mercury"];
    const places = trio.map((p) => ({ p, h: houseFrom(L, c.signOf[p]) }));
    const placed = places.every((x) => [1, 2, 4, 5, 7, 9, 10].includes(x.h));
    const jupSign = c.signOf.Jupiter;
    const jupStrong = OWN.Jupiter.includes(jupSign) || EXALT.Jupiter === jupSign || [4, 3, 0, 7].includes(jupSign);
    push("saraswati", "Saraswati Yoga", placed && jupStrong,
      places.map((x) => `${x.p} in house ${x.h}`).join(", ") +
      ` (kendra/trikona/2nd required); Jupiter in ${SIGNS[jupSign]} (${jupStrong ? "own/exaltation/friendly sign" : "not own/exaltation/friendly sign"}).`,
      SOURCES.saraswati);
  }

  // 7. Lakshmi (declared Phaladeepika form): 9th lord in own or
  // exaltation sign placed in a kendra/trikona, lagna lord not in a
  // dusthana and not debilitated (declared strength proxy — full
  // shadbala is not part of the facts).
  {
    const lord9 = lordOfHouse(L, 9);
    const s9 = c.signOf[lord9];
    const h9 = houseFrom(L, s9);
    const dignified9 = OWN[lord9].includes(s9) || EXALT[lord9] === s9;
    const lagnaLord = SIGN_LORDS[L];
    const hLL = houseFrom(L, c.signOf[lagnaLord]);
    const llOk = ![6, 8, 12].includes(hLL) && DEBIL[lagnaLord] !== c.signOf[lagnaLord];
    push("lakshmi", "Lakshmi Yoga", dignified9 && [1, 4, 5, 7, 9, 10].includes(h9) && llOk,
      `9th lord ${lord9} is in ${SIGNS[s9]} (house ${h9}; ${dignified9 ? "own/exaltation sign" : "not own/exaltation sign"}); lagna lord ${lagnaLord} is in house ${hLL}${llOk ? "" : " (dusthana or debilitation — declared strength proxy fails)"}.`,
      SOURCES.lakshmi);
  }

  // 8. Nabhasa subset: Ashraya (Rajju/Musala/Nala) + Sankhya
  // (Gola/Yuga/Shoola). Seven grahas Sun–Saturn, whole-sign, pattern
  // only. Sankhya suppressed if an Ashraya form is present (within
  // this checked subset — declared in NABHASA_NOTE).
  {
    const signs7 = SEVEN.map((p) => c.signOf[p]);
    const modality = signs7.map((s) => s % 3); // 0 movable, 1 fixed, 2 dual
    const ashraya = [
      ["rajju", "Rajju Yoga (Nabhasa Ashraya)", 0, "movable"],
      ["musala", "Musala Yoga (Nabhasa Ashraya)", 1, "fixed"],
      ["nala", "Nala Yoga (Nabhasa Ashraya)", 2, "dual"],
    ];
    let ashrayaPresent = null;
    for (const [id, name, mod, label] of ashraya) {
      const present = modality.every((m) => m === mod);
      if (present) ashrayaPresent = name;
      push(id, name, present,
        `Sun–Saturn occupy ${[...new Set(signs7)].map((s) => SIGNS[s]).join(", ")}; all seven in ${label} signs: ${present ? "yes" : "no"}. Pattern only, no interpretation attached. ${NABHASA_NOTE}`,
        SOURCES.nabhasa);
    }
    const distinct = new Set(signs7).size;
    const sankhya = [
      ["gola", "Gola Yoga (Nabhasa Sankhya)", 1],
      ["yuga", "Yuga Yoga (Nabhasa Sankhya)", 2],
      ["shoola", "Shoola Yoga (Nabhasa Sankhya)", 3],
    ];
    for (const [id, name, n] of sankhya) {
      const pattern = distinct === n;
      const suppressed = pattern && ashrayaPresent !== null;
      push(id, name, pattern && !suppressed,
        `Sun–Saturn occupy ${distinct} distinct sign(s) (${[...new Set(signs7)].map((s) => SIGNS[s]).join(", ")}); ${name.split(" ")[0]} is the ${n}-sign count pattern.${suppressed ? ` Pattern present but classically suppressed because ${ashrayaPresent} is also present (suppression judged within the checked Ashraya+Sankhya subset).` : ""} Pattern only, no interpretation attached.`,
        SOURCES.nabhasa, suppressed ? { suppressedBy: ashrayaPresent } : {});
    }
  }

  // 9. Bhava-yoga subset: dusthana lord in its own house
  // (Harsha/Sarala/Vimala patterns). Caution printed in evidence:
  // these names in Phaladeepika VI are not the modern Vipareeta
  // Rajayoga definitions and are not merged with them here.
  for (const [house, name] of [[6, "Harsha"], [8, "Sarala"], [12, "Vimala"]]) {
    const lord = lordOfHouse(L, house);
    const h = houseFrom(L, c.signOf[lord]);
    push(`${name.toLowerCase()}-bhava`, `${name} (bhava-yoga pattern)`, h === house,
      `${house}th lord ${lord} is in ${SIGNS[c.signOf[lord]]}, house ${h}${h === house ? " — its own house" : ""}. Caution: ${name} in Phaladeepika VI is not the modern Vipareeta definition; reported as a placement pattern only.`,
      SOURCES.bhavaYoga);
  }

  return out;
}

// ------------------------------------------------------------ profession

const SOURCE_PERSON = {
  Sun: "father", Moon: "mother", Mars: "enemy/rival", Mercury: "friend",
  Jupiter: "elder brother/mentor", Venus: "wife/partner", Saturn: "servant/subordinate",
  Rahu: "not in the classical seven-graha list", Ketu: "not in the classical seven-graha list",
};
// Occupation fields per navamsa lord, own-words summary of Brihat
// Jataka X / Phaladeepika V lists (lists differ slightly between texts;
// this is the declared chosen summary, not a quotation).
const OCCUPATIONS = {
  Sun: ["gold and valuables", "wool and textiles", "medicine", "perfumes", "service under authority/government"],
  Moon: ["agriculture and food", "water and liquids", "public-facing trade", "care and hospitality"],
  Mars: ["metal and tools", "fire-related work and cooking", "land and property", "uniformed/competitive work"],
  Mercury: ["writing and publishing", "accounts and finance records", "trade and commerce", "handicraft", "communication and IT"],
  Jupiter: ["teaching", "law and counsel", "finance and banking", "religious/charitable institutions"],
  Venus: ["arts and entertainment", "beauty and luxury goods", "hospitality", "vehicles and comforts"],
  Saturn: ["labour and service work", "earth, mining and construction", "old/recycled goods", "long-duration, repetitive work"],
};

export function professionPanel(chart) {
  const c = normalizeChart(chart);
  requireGrahas(c, NINE);
  const L = c.lagnaSign;
  const tenthSign = signOfHouse(L, 10);
  const tenthLord = SIGN_LORDS[tenthSign];
  const lines = [];
  const line = (topic, text) => lines.push({ topic, text, source: SOURCES.profession });

  const in10Lagna = NINE.filter((p) => c.signOf[p] === tenthSign);
  const tenthFromMoonSign = signOfHouse(c.signOf.Moon, 10);
  const in10Moon = NINE.filter((p) => c.signOf[p] === tenthFromMoonSign);
  line("10th house from Lagna",
    `The 10th house is ${SIGNS[tenthSign]}, ruled by ${tenthLord}, who sits in ${SIGNS[c.signOf[tenthLord]]} (house ${houseFrom(L, c.signOf[tenthLord])}).` +
    (in10Lagna.length
      ? ` Occupied by ${in10Lagna.join(", ")} — classically the livelihood is linked through ${in10Lagna.map((p) => `${p} (${SOURCE_PERSON[p]})`).join(", ")}.`
      : " No graha occupies it, so the classical source-person rule gives no name from Lagna."));
  line("10th house from Moon",
    `The 10th from the Moon is ${SIGNS[tenthFromMoonSign]}.` +
    (in10Moon.length
      ? ` Occupied by ${in10Moon.join(", ")} — source-person indication: ${in10Moon.map((p) => `${p} (${SOURCE_PERSON[p]})`).join(", ")}.`
      : " No graha occupies it, so no source-person indication from the Moon."));

  // Three navamsa candidates: lord of the navamsa occupied by the
  // 10th lord counted from Lagna, Moon and Sun. All three are shown
  // (Phaladeepika: strongest wins; strength here is not re-scored).
  const candidates = [];
  for (const [from, refSign] of [["Lagna", L], ["Moon", c.signOf.Moon], ["Sun", c.signOf.Sun]]) {
    const lord10 = SIGN_LORDS[signOfHouse(refSign, 10)];
    const d9 = c.d9SignOf[lord10];
    if (typeof d9 !== "number") {
      candidates.push({ from, tenthLord: lord10, navamsaSign: null, navamsaLord: null, occupations: [],
        note: `Navamsa of ${lord10} unavailable (no longitude/navamsa in the facts) — candidate not judged.` });
      continue;
    }
    const navLord = SIGN_LORDS[d9];
    candidates.push({
      from, tenthLord: lord10, navamsaSign: d9, navamsaSignName: SIGNS[d9],
      navamsaLord: navLord, occupations: OCCUPATIONS[navLord],
      navamsaLordStrong: OWN[navLord].includes(c.signOf[navLord]) || EXALT[navLord] === c.signOf[navLord],
    });
  }
  for (const cand of candidates) {
    line(`Navamsa candidate (from ${cand.from})`,
      cand.navamsaLord
        ? `10th lord from ${cand.from} is ${cand.tenthLord}, in ${cand.navamsaSignName} navamsa, whose lord is ${cand.navamsaLord}. Classical fields for ${cand.navamsaLord}: ${cand.occupations.join("; ")}.` +
          (cand.navamsaLordStrong
            ? ` ${cand.navamsaLord} is in its own/exaltation sign — Phaladeepika V.9 reads a strong navamsa lord as wealth with less exertion (classical statement, not a guarantee).`
            : "")
        : cand.note);
  }

  // Karakas: Saturn (work/labour) and Mercury (skill/commerce).
  for (const [p, role] of [["Saturn", "work, labour and persistence"], ["Mercury", "skill, trade and communication"]]) {
    line(`${p} (karaka)`,
      `${p}, karaka of ${role}, is in ${SIGNS[c.signOf[p]]}, house ${houseFrom(L, c.signOf[p])} from Lagna` +
      (OWN[p].includes(c.signOf[p]) ? " (own sign)" : EXALT[p] === c.signOf[p] ? " (exaltation sign)" : DEBIL[p] === c.signOf[p] ? " (debilitation sign)" : "") + ".");
  }

  // Own-country vs foreign earning, Phaladeepika V.9 as reported:
  // the 10th sign or the navamsa sign (of the 10th lord from Lagna)
  // occupied or aspected by its lord, or a fixed sign → own country;
  // otherwise foreign earning. No standalone "foreign settlement yoga"
  // was found in the chapters read — this is the rule, stated as such.
  const fixed = (s) => s % 3 === 1;
  const d9of10Lord = c.d9SignOf[tenthLord];
  const reasons = [];
  let own = false;
  if (fixed(tenthSign)) { own = true; reasons.push(`10th sign ${SIGNS[tenthSign]} is a fixed sign`); }
  if (c.signOf[tenthLord] === tenthSign) { own = true; reasons.push(`10th lord ${tenthLord} occupies the 10th sign`); }
  else if (aspectsSign(c, tenthLord, tenthSign)) { own = true; reasons.push(`10th lord ${tenthLord} aspects the 10th sign (whole-sign aspect)`); }
  if (typeof d9of10Lord === "number") {
    const navLord = SIGN_LORDS[d9of10Lord];
    if (fixed(d9of10Lord)) { own = true; reasons.push(`navamsa sign of the 10th lord (${SIGNS[d9of10Lord]}) is fixed`); }
    if (c.signOf[navLord] === d9of10Lord) { own = true; reasons.push(`navamsa lord ${navLord} occupies ${SIGNS[d9of10Lord]} in the rasi chart`); }
    else if (aspectsSign(c, navLord, d9of10Lord)) { own = true; reasons.push(`navamsa lord ${navLord} aspects ${SIGNS[d9of10Lord]} (whole-sign aspect)`); }
  } else {
    reasons.push("navamsa of the 10th lord unavailable, so only the 10th-sign half of the rule was judged");
  }
  const ownVsForeign = {
    verdict: own ? "own-country indication" : "foreign-earning indication",
    reasons: own ? reasons : [...reasons, "neither the 10th sign nor the 10th lord's navamsa sign is fixed, occupied or aspected by its lord"],
    source: "Phaladeepika V.9 (as reported 2026-12-24; no standalone foreign-settlement yoga was found in the chapters read)",
  };
  line("Own country / foreign earning",
    `Phaladeepika V.9 rule gives: ${ownVsForeign.verdict} — ${ownVsForeign.reasons.join("; ")}. This is an earning-place indication in the classical text, not a prediction of residence or immigration outcome.`);

  return {
    tenthSign, tenthSignName: SIGNS[tenthSign], tenthLord,
    tenthLordSign: c.signOf[tenthLord], tenthLordHouse: houseFrom(L, c.signOf[tenthLord]),
    planetsIn10thFromLagna: in10Lagna, planetsIn10thFromMoon: in10Moon,
    sourcePersons: {
      fromLagna: in10Lagna.map((p) => ({ planet: p, person: SOURCE_PERSON[p] })),
      fromMoon: in10Moon.map((p) => ({ planet: p, person: SOURCE_PERSON[p] })),
    },
    navamsaCandidates: candidates,
    karakas: ["Saturn", "Mercury"].map((p) => ({
      planet: p, sign: c.signOf[p], signName: SIGNS[c.signOf[p]], house: houseFrom(L, c.signOf[p]),
    })),
    ownVsForeign,
    lines,
    disclaimer: "Classical indications only — no job, income or outcome is guaranteed by any placement above.",
    source: SOURCES.profession,
  };
}

// ------------------------------------------------------------ dashakoota

const GANA_OF_NAK = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
const GANA_NAMES = ["Deva", "Manushya", "Rakshasa"];
const YONI_OF_NAK = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YONI_NAMES = ["Horse", "Elephant", "Sheep", "Serpent", "Dog", "Cat", "Rat", "Cow", "Buffalo", "Tiger", "Deer", "Monkey", "Mongoose", "Lion"];
const YONI_ENEMIES = [[0, 8], [1, 13], [2, 11], [3, 12], [4, 10], [5, 6], [7, 9]];
// Rajju groups (five body groups), nakshatra indices 0-based.
const RAJJU_GROUPS = [
  ["Pada (feet)", [0, 8, 9, 17, 18, 26]],
  ["Kati (thigh/waist)", [1, 7, 10, 16, 19, 25]],
  ["Nabhi (navel)", [2, 6, 11, 15, 20, 24]],
  ["Kantha (neck)", [3, 5, 12, 14, 21, 23]],
  ["Siro (head)", [4, 13, 22]],
];
const rajjuOf = (nakIdx) => RAJJU_GROUPS.find(([, list]) => list.includes(nakIdx))[0];
// Vedha pairs (13) + the Mrigashira–Chitra–Dhanishta triangle.
const VEDHA_PAIRS = [[0, 17], [1, 16], [2, 15], [3, 14], [5, 21], [6, 20], [7, 19], [8, 18], [9, 26], [10, 25], [11, 24], [12, 23], [13, 22]];
const VEDHA_TRIANGLE = [4, 13, 22];
// Vashya sign table (declared variant): signs listed are vashya
// (attracted/amenable) to the key sign.
const VASHYA_SIGNS = {
  0: [4, 7], 1: [3, 6], 2: [5], 3: [7, 8], 4: [6], 5: [11, 2],
  6: [9, 5], 7: [3], 8: [11], 9: [0], 10: [0], 11: [9],
};
const NATURAL_FRIENDS = {
  Sun: ["Moon", "Mars", "Jupiter"], Moon: ["Sun", "Mercury"], Mars: ["Sun", "Moon", "Jupiter"],
  Mercury: ["Sun", "Venus"], Jupiter: ["Sun", "Moon", "Mars"], Venus: ["Mercury", "Saturn"],
  Saturn: ["Mercury", "Venus"],
};
const NATURAL_ENEMIES = {
  Sun: ["Venus", "Saturn"], Moon: [], Mars: ["Mercury"], Mercury: ["Moon"],
  Jupiter: ["Mercury", "Venus"], Venus: ["Sun", "Moon"], Saturn: ["Sun", "Moon", "Mars"],
};
// Same-nakshatra exception list for Dinam (declared variant).
const SAME_NAK_EXCEPTION = [3, 4, 9, 12, 14, 16, 21, 25, 26]; // Rohini, Mrigashira, Magha, Hasta, Swati, Anuradha, Shravana, Uttara Bhadrapada, Revati

function moonFacts(abs, label) {
  if (typeof abs !== "number" || !Number.isFinite(abs)) throw new Error(`dashakoota: ${label} Moon longitude required`);
  const a = ((abs % 360) + 360) % 360;
  const nakIdx = Math.floor(a / (360 / 27));
  const signIdx = Math.floor(a / 30);
  return { abs: a, nakIdx, nakName: NAKS[nakIdx], signIdx, signName: SIGNS[signIdx], lord: SIGN_LORDS[signIdx] };
}

export function dashakoota(girlMoonAbs, boyMoonAbs) {
  const g = moonFacts(girlMoonAbs, "girl");
  const b = moonFacts(boyMoonAbs, "boy");
  const count = ((b.nakIdx - g.nakIdx) % 27 + 27) % 27 + 1; // bride → groom, inclusive
  const signDist = ((b.signIdx - g.signIdx) % 12 + 12) % 12 + 1;
  const lordsSameOrFriends = g.lord === b.lord ||
    (NATURAL_FRIENDS[g.lord].includes(b.lord) && NATURAL_FRIENDS[b.lord].includes(g.lord));
  const results = [];
  const add = (name, status, evidence, extra = {}) =>
    results.push({ name, status, evidence, source: SOURCES.dashakoota, ...extra });

  // 1. Dinam: count bride→groom, residue mod 9 in {2,4,6,8} passes.
  // Tamil/Kerala accepted counts differ — variant declared.
  {
    const residue = ((count - 1) % 9) + 1;
    let status = [2, 4, 6, 8].includes(residue) ? "pass" : "fail";
    let note = "";
    if (status === "fail" && g.nakIdx === b.nakIdx && SAME_NAK_EXCEPTION.includes(g.nakIdx)) {
      status = "pass";
      note = ` Same-nakshatra exception applied: ${g.nakName} is in the declared exception list (Rohini/Mrigashira/Magha/Hasta/Swati/Anuradha/Shravana/Uttara Bhadrapada/Revati).`;
    }
    add("Dinam", status,
      `Count from bride's ${g.nakName} to groom's ${b.nakName} is ${count}; residue mod 9 is ${residue} (2/4/6/8 pass in the declared variant; Tamil and Kerala accepted counts differ).${note}`,
      { chief: true });
  }
  // 2. Ganam: same gana passes; Deva–Manushya passes either way;
  // Rakshasa with Deva/Manushya does not. Neutral wording only.
  {
    const gg = GANA_OF_NAK[g.nakIdx], bg = GANA_OF_NAK[b.nakIdx];
    const pass = gg === bg || (gg !== 2 && bg !== 2);
    add("Ganam", pass ? "pass" : "fail",
      `Bride ${GANA_NAMES[gg]} gana, groom ${GANA_NAMES[bg]} gana. Same gana, or Deva–Manushya pairing, passes in the declared rule; a Rakshasa pairing with Deva/Manushya is read as a temperament mismatch to discuss, nothing stronger.`,
      { chief: true });
  }
  // 3. Mahendram.
  add("Mahendram", [4, 7, 10, 13, 16, 19, 22, 25].includes(count) ? "pass" : "fail",
    `Groom's nakshatra is the ${count}th from the bride's (4/7/10/13/16/19/22/25 pass).`);
  // 4. Stree Deergham: groom beyond the 13th from bride (thresholds vary).
  add("Stree Deergham", count > 13 ? "pass" : "fail",
    `Groom's nakshatra is the ${count}th from the bride's; beyond the 13th passes in the declared variant (published thresholds vary).`);
  // 5. Yoni: fail only for the classical enemy-animal pairs.
  {
    const gy = YONI_OF_NAK[g.nakIdx], by = YONI_OF_NAK[b.nakIdx];
    const enemy = YONI_ENEMIES.some(([x, y]) => (x === gy && y === by) || (x === by && y === gy));
    add("Yoni", enemy ? "fail" : "pass",
      `Bride's yoni ${YONI_NAMES[gy]}, groom's ${YONI_NAMES[by]}${enemy ? " — a classical enemy pair" : gy === by ? " — same yoni" : " — not an enemy pair"}.`,
      { chief: true });
  }
  // 6. Rasi: sign distance; 2/12, 5/9, 6/8 fail, with the classical
  // cancellation when sign lords are the same/friends or signs are
  // 7th from each other.
  {
    const bad = [2, 12, 5, 9, 6, 8].includes(signDist);
    const cancelled = bad && (lordsSameOrFriends || signDist === 7);
    add("Rasi", !bad || cancelled ? "pass" : "fail",
      `Groom's Moon sign ${b.signName} is the ${signDist}th from bride's ${g.signName} (2/12, 5/9, 6/8 do not pass).` +
      (cancelled ? ` Cancellation applies: Moon-sign lords ${g.lord}/${b.lord} are the same or mutual natural friends.` : ""),
      { chief: true, cancelled });
  }
  // 7. Rasiyathipathy: sign lords same/friendly pass; enemy fails.
  {
    const enemy = NATURAL_ENEMIES[g.lord].includes(b.lord) || NATURAL_ENEMIES[b.lord].includes(g.lord);
    const pass = g.lord === b.lord || (!enemy &&
      (NATURAL_FRIENDS[g.lord].includes(b.lord) || NATURAL_FRIENDS[b.lord].includes(g.lord)));
    add("Rasiyathipathy", pass ? "pass" : "fail",
      `Moon-sign lords: bride ${g.lord} (${g.signName}), groom ${b.lord} (${b.signName}) — ${g.lord === b.lord ? "same lord" : enemy ? "natural enemies" : pass ? "natural friendship at least one way, no enmity" : "neutral to each other (does not pass in the declared rule)"}.`);
  }
  // 8. Vashyam: same sign, or either sign in the other's vashya list
  // (declared table variant; direction shown).
  {
    const boyToGirl = (VASHYA_SIGNS[g.signIdx] || []).includes(b.signIdx);
    const girlToBoy = (VASHYA_SIGNS[b.signIdx] || []).includes(g.signIdx);
    const pass = g.signIdx === b.signIdx || boyToGirl || girlToBoy;
    add("Vashyam", pass ? "pass" : "fail",
      `Bride ${g.signName}, groom ${b.signName}: ${g.signIdx === b.signIdx ? "same sign" : boyToGirl ? "groom's sign is vashya to bride's sign in the declared table" : girlToBoy ? "bride's sign is vashya to groom's sign in the declared table" : "neither sign is in the other's vashya list in the declared table"}.`);
  }
  // 9. Rajju: same body group does not pass. Neutral caution wording.
  {
    const gr = rajjuOf(g.nakIdx), br = rajjuOf(b.nakIdx);
    add("Rajju", gr !== br ? "pass" : "fail",
      `Bride ${g.nakName} is ${gr} rajju, groom ${b.nakName} is ${br} rajju. ${gr !== br ? "Different rajju groups pass." : "Same rajju group — classically treated as a caution to weigh with the whole chart, not as a verdict on the match."}`,
      { chief: true });
  }
  // 10. Vedhai: classical obstructing pairs + triangle.
  {
    const pair = VEDHA_PAIRS.some(([x, y]) =>
      (x === g.nakIdx && y === b.nakIdx) || (x === b.nakIdx && y === g.nakIdx));
    const triangle = g.nakIdx !== b.nakIdx &&
      VEDHA_TRIANGLE.includes(g.nakIdx) && VEDHA_TRIANGLE.includes(b.nakIdx);
    add("Vedhai", pair || triangle ? "fail" : "pass",
      pair ? `${g.nakName}–${b.nakName} is one of the 13 classical vedha pairs.`
        : triangle ? `${g.nakName}–${b.nakName} falls in the Mrigashira–Chitra–Dhanishta vedha triangle.`
        : `${g.nakName}–${b.nakName} is not a vedha pair or triangle pairing.`);
  }

  const chief = results.filter((r) => r.chief).map((r) => ({ name: r.name, status: r.status }));
  return {
    girl: g, boy: b,
    poruthams: results,
    chief,
    summaryNote:
      "Older Dashakoota form is a pass/fail list, not a total — no score out of ten is computed or implied. " +
      "Dinam, Ganam, Yoni, Rasi and Rajju are the chief five; classical guidance looks for at least five of the ten agreeing, " +
      "with cancellations (same/friendly Moon-sign lords, signs 7th from each other) weighed alongside. " +
      "This compares two Moons only; no study shows either matching system predicts marriage outcomes.",
    source: SOURCES.dashakoota,
  };
}

// --------------------------------------------------------------- muhurta

export const NAKSHATRA_GROUPS = {
  Dhruva: [3, 11, 20, 25],          // Rohini, Uttara Phalguni, Uttara Ashadha, Uttara Bhadrapada
  Chara: [14, 6, 21, 22, 23],       // Swati, Punarvasu, Shravana, Dhanishta, Shatabhisha
  Ugra: [1, 9, 10, 19, 24],         // Bharani, Magha, Purva Phalguni, Purva Ashadha, Purva Bhadrapada
  Mishra: [2, 15],                  // Krittika, Vishakha
  Kshipra: [0, 7, 12],              // Ashwini, Pushya, Hasta
  Mridu: [4, 13, 16, 26],           // Mrigashira, Chitra, Anuradha, Revati
  Tikshna: [5, 8, 17, 18],          // Ardra, Ashlesha, Jyeshtha, Mula
};
const GROUP_OF_NAK = {};
for (const [group, list] of Object.entries(NAKSHATRA_GROUPS)) {
  for (const i of list) GROUP_OF_NAK[i] = group;
}
export const MUHURTA_ACTIVITY_NAMES = ["buying", "selling", "shop-opening", "griha-pravesh"];

// Group application per activity (declared): buying favours soft/
// swift/stable groups and avoids fierce/sharp; selling is the reverse
// (goods parting), with fixed Dhruva avoided; shop opening favours
// stable/soft/swift; griha pravesh favours Mridu/Dhruva per
// Muhurta Chintamani 13.1-6 as reported.
const ACTIVITY_GROUPS = {
  "buying": { favourable: ["Mridu", "Kshipra", "Dhruva"], avoid: ["Ugra", "Tikshna"], source: SOURCES.muhurtaTrade },
  "selling": { favourable: ["Ugra", "Tikshna", "Mishra", "Chara"], avoid: ["Dhruva"], source: SOURCES.muhurtaTrade },
  "shop-opening": { favourable: ["Dhruva", "Mridu", "Kshipra"], avoid: ["Ugra", "Tikshna"], source: SOURCES.muhurtaTrade },
  "griha-pravesh": { favourable: ["Mridu", "Dhruva"], avoid: ["Ugra", "Tikshna"], source: SOURCES.grihaPravesh },
};
// Panchaka per-event exceptions (Raman, as reported): occupation
// avoid Raja; building/home entry avoid Raja+Agni. Buying/selling
// have no named exception in the report — caution only, declared.
const PANCHAKA_AVOID = {
  "shop-opening": ["Raja"],
  "griha-pravesh": ["Raja", "Agni"],
  "buying": [],
  "selling": [],
};
const PANCHAKA_TYPES = { 1: "Mrityu", 2: "Agni", 4: "Raja", 6: "Chora", 8: "Roga" };

export function muhurtaActivity(dayFacts, activity) {
  const act = String(activity || "").toLowerCase().replace(/[_\s]+/g, "-");
  if (["medical", "surgery", "operation", "treatment"].includes(act)) {
    throw new Error("muhurtaActivity: medical/surgery muhurta is not offered");
  }
  const rule = ACTIVITY_GROUPS[act];
  if (!rule) throw new Error(`muhurtaActivity: unknown activity "${activity}" (use ${MUHURTA_ACTIVITY_NAMES.join(", ")})`);
  if (!dayFacts || !Number.isInteger(dayFacts.nakshatraIdx) || dayFacts.nakshatraIdx < 0 || dayFacts.nakshatraIdx > 26) {
    throw new Error("muhurtaActivity: dayFacts.nakshatraIdx (0-26) required");
  }
  const nakIdx = dayFacts.nakshatraIdx;
  const group = GROUP_OF_NAK[nakIdx];
  const reasons = [];
  const reason = (effect, text, source) => reasons.push({ effect, text, source });

  if (rule.favourable.includes(group)) {
    reason("favourable", `${NAKS[nakIdx]} is a ${group} nakshatra, a favourable group for ${act} in the declared group application.`, rule.source);
  } else if (rule.avoid.includes(group)) {
    reason("avoid", `${NAKS[nakIdx]} is a ${group} nakshatra, an avoid group for ${act} in the declared group application.`, rule.source);
  } else {
    reason("neutral", `${NAKS[nakIdx]} is a ${group} nakshatra — neither a favourable nor an avoid group for ${act} in the declared group application.`, rule.source);
  }

  // Panchaka: active while the Moon is in Aquarius–Pisces (site
  // convention); without a Moon sign, nakshatra Dhanishta–Revati is
  // used as the declared approximation. Type from the declared
  // formula variant: (paksha tithi + vara Sun=1..Sat=7 + nakshatra
  // number) mod 9 → 1 Mrityu, 2 Agni, 4 Raja, 6 Chora, 8 Roga.
  const moonSign = typeof dayFacts.moonSign === "number" ? dayFacts.moonSign : null;
  const panchakaActive = moonSign !== null ? (moonSign === 10 || moonSign === 11) : nakIdx >= 22;
  let panchakaType = null;
  if (panchakaActive) {
    const tithiRaw = typeof dayFacts.tithi === "object" && dayFacts.tithi !== null ? dayFacts.tithi.number : dayFacts.tithi;
    const varaRaw = typeof dayFacts.vara === "object" && dayFacts.vara !== null ? dayFacts.vara.index : dayFacts.vara;
    if (typeof tithiRaw === "number" && typeof varaRaw === "number") {
      const pakshaTithi = ((tithiRaw - 1) % 15) + 1;
      const remainder = (pakshaTithi + (varaRaw + 1) + (nakIdx + 1)) % 9;
      panchakaType = PANCHAKA_TYPES[remainder] || "none-by-formula";
    }
    const avoidTypes = PANCHAKA_AVOID[act];
    if (panchakaType && avoidTypes.includes(panchakaType)) {
      reason("avoid", `Panchaka is active (Moon in ${moonSign !== null ? SIGNS[moonSign] : "Dhanishta–Revati range"}) and the declared formula gives ${panchakaType} Panchaka, which the per-event exceptions say to avoid for ${act}.`, SOURCES.panchaka);
    } else if (panchakaType === "none-by-formula") {
      reason("neutral", "Panchaka range is active by Moon sign, but the declared formula gives no named Panchaka type for this tithi/vara/nakshatra combination.", SOURCES.panchaka);
    } else {
      reason("neutral",
        `Panchaka is active (Moon in ${moonSign !== null ? SIGNS[moonSign] : "Dhanishta–Revati range"})${panchakaType ? `, type ${panchakaType} by the declared formula` : ", type not computed (tithi/vara not supplied)"}. ` +
        (avoidTypes.length
          ? `Per-event exceptions for ${act} name ${avoidTypes.join(" + ")} Panchaka; this is not that type, so it is a caution, not an avoid.`
          : `No per-event Panchaka exception for ${act} is named in the report, so this is a caution, not an avoid.`),
        SOURCES.panchaka);
    }
  }

  if (act === "griha-pravesh") {
    if (typeof dayFacts.lagnaSign === "number") {
      const fixedOrUpachaya = dayFacts.lagnaSign % 3 === 1 || [2, 5, 9, 10].includes(dayFacts.lagnaSign);
      reason(fixedOrUpachaya ? "favourable" : "neutral",
        `Proposed lagna ${SIGNS[dayFacts.lagnaSign]} is ${dayFacts.lagnaSign % 3 === 1 ? "a fixed sign" : [2, 5, 9, 10].includes(dayFacts.lagnaSign) ? "an upachaya sign from Aries (declared simplification — upachaya is normally counted from the person's Moon)" : "neither fixed nor upachaya in the declared check"}; Grihapravesha prefers a fixed/upachaya lagna.`,
        SOURCES.grihaPravesh);
    }
    for (const [house, occupied] of [[4, dayFacts.house4Occupied], [8, dayFacts.house8Occupied]]) {
      if (typeof occupied === "boolean") {
        reason(occupied ? "avoid" : "favourable",
          `${house}th house from the proposed lagna is ${occupied ? "occupied — Grihapravesha asks for it empty" : "empty, as Grihapravesha asks"}.`,
          SOURCES.grihaPravesh);
      }
    }
    const combust = [];
    if (dayFacts.jupiterCombust) combust.push("Jupiter");
    if (dayFacts.venusCombust) combust.push("Venus");
    if (combust.length) {
      if (dayFacts.oldHouse) {
        reason("neutral", `${combust.join(" and ")} combust, but this is entry into an old/previously-lived house: the old-house exception waives the Jupiter/Venus combustion block.`, SOURCES.grihaPravesh);
      } else {
        reason("avoid", `${combust.join(" and ")} combust — a block for new-house Grihapravesha (waived only for an old/previously-lived house).`, SOURCES.grihaPravesh);
      }
    }
    if (dayFacts.adhikaMasa) {
      reason(dayFacts.oldHouse ? "neutral" : "avoid",
        dayFacts.oldHouse
          ? "Adhika masa noted; treated as caution for old-house entry in the declared application (the verse exception names combustion, not adhika masa)."
          : "Adhika masa — a block for new-house Grihapravesha in the declared application.",
        SOURCES.grihaPravesh);
    }
    reason("neutral", "Door-direction tithi and month suitability need the house/door inputs and are not judged here.", SOURCES.grihaPravesh);
  }

  const verdict = reasons.some((r) => r.effect === "avoid") ? "avoid"
    : reasons.some((r) => r.effect === "favourable") ? "favourable" : "neutral";
  return {
    activity: act,
    nakshatraIdx: nakIdx, nakshatraName: NAKS[nakIdx], group,
    panchaka: { active: panchakaActive, type: panchakaType },
    verdict, reasons,
    note: "Filter verdict only — favourable means this day passes the declared classical filters for the activity, not that the day is 'best' or an outcome is assured.",
    source: rule.source,
  };
}
