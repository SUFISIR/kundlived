// Phase 2B — expanded yogas, profession panel, Dashakoota, Muhurta
// activity layer. Golden chart (real engine) + hand-built synthetic
// charts with known placements. Run: cd site && node tests/verify-phase2b.mjs
import { createKundliEngine } from "../js/kundli.js";
import {
  expandedYogas, professionPanel, dashakoota, muhurtaActivity,
  SOURCES, NABHASA_NOTE, NAKSHATRA_GROUPS,
} from "../js/phase2b.js";

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
const byId = (list) => Object.fromEntries(list.map((y) => [y.id, y]));

// Synthetic chart builder: complete signOf, overridden per case.
const BASE = { Sun: 0, Moon: 3, Mars: 6, Mercury: 2, Jupiter: 8, Venus: 1, Saturn: 9, Rahu: 5, Ketu: 11 };
const chart = (signOver = {}, lagnaSign = 0, extra = {}) =>
  ({ lagnaSign, signOf: { ...BASE, ...signOver }, ...extra });

// ---------- golden chart ----------
const engine = await createKundliEngine();
const golden = engine.computeChart({ name: "Golden", year: 1996, month: 5, day: 29, hour: 16, minute: 59, second: 0, lat: 29.1492, lon: 75.7217, tzOffsetMinutes: 330 });
const gy = expandedYogas(golden);
check("golden: yogas returned", gy.length >= 20, `${gy.length}`);
check("golden: every yoga has name/present/evidence/source",
  gy.every((y) => y.name && typeof y.present === "boolean" && y.evidence && y.source));
check("golden: 5 Mahapurusha-from-Moon entries",
  gy.filter((y) => y.name.includes("Mahapurusha from Moon")).length === 5);
check("golden: lunar naming exclusive (at most one of Sunapha/Anapha/Durudhura/Kemadruma-check)",
  ["sunapha", "anapha", "durudhura", "kemadruma-check"].filter((id) => byId(gy)[id].present).length <= 1);
const gp = professionPanel(golden);
check("golden: profession panel shape",
  gp.tenthLord && gp.navamsaCandidates.length === 3 && gp.lines.length >= 6 &&
  ["own-country indication", "foreign-earning indication"].includes(gp.ownVsForeign.verdict) &&
  gp.disclaimer.includes("no job"));
console.log("golden present yogas:", gy.filter((y) => y.present).map((y) => y.name).join("; ") || "(none)");
console.log(`golden profession: 10th ${gp.tenthSignName}/${gp.tenthLord}, verdict ${gp.ownVsForeign.verdict}`);

// ---------- Parivartana classification ----------
{
  // Lagna Aries: Sun in Cancer (4th, Moon's sign), Moon in Leo (5th, Sun's sign) -> Maha
  const y = byId(expandedYogas(chart({ Sun: 3, Moon: 4 })));
  const ex = Object.values(y).find((v) => v.id.startsWith("parivartana-") && v.present);
  check("parivartana Maha (houses 4-5)", !!ex && ex.classification === "Maha", JSON.stringify(ex));
}
{
  // Mercury in Libra (7th), Venus in Gemini (3rd) -> Khala
  const y = expandedYogas(chart({ Mercury: 6, Venus: 2 }));
  const ex = y.find((v) => v.id === "parivartana-mercury-venus");
  check("parivartana Khala (3rd involved, no dusthana)", !!ex && ex.present && ex.classification === "Khala", JSON.stringify(ex));
}
{
  // Mars in Virgo (6th), Mercury in Aries (1st) -> Dainya
  const y = expandedYogas(chart({ Mars: 5, Mercury: 0 }));
  const ex = y.find((v) => v.id === "parivartana-mars-mercury");
  check("parivartana Dainya (6th involved)", !!ex && ex.present && ex.classification === "Dainya", JSON.stringify(ex));
}
{
  const y = byId(expandedYogas(chart({ Sun: 0, Moon: 1, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5, Saturn: 6 })));
  check("parivartana absent entry when no exchange", y.parivartana && y.parivartana.present === false);
}

// ---------- Adhi / Kartari ----------
{
  // Moon Aries; Jupiter Virgo (6th), Venus Libra (7th), Mercury Scorpio (8th) from Moon
  const y = byId(expandedYogas(chart({ Moon: 0, Jupiter: 5, Venus: 6, Mercury: 7 })));
  check("Adhi from Moon present (6/7/8 benefics)", y["adhi-from-moon"].present && y["adhi-from-moon"].grade === 3);
  const partial = byId(expandedYogas(chart({ Moon: 0, Jupiter: 5, Venus: 6, Mercury: 2 })));
  check("Adhi partial not present, grade shown", !partial["adhi-from-moon"].present && partial["adhi-from-moon"].grade === 2);
}
{
  // Lagna Aries flanked by Venus (Taurus) + Jupiter (Pisces): Shubha Kartari
  const y = byId(expandedYogas(chart({ Venus: 1, Jupiter: 11, Mercury: 2 })));
  check("Shubha Kartari from Lagna", y["shubha-kartari-lagna"].present);
  const p = byId(expandedYogas(chart({ Saturn: 1, Rahu: 11, Venus: 6, Jupiter: 8, Mercury: 2 })));
  check("Papa Kartari from Lagna", p["papa-kartari-lagna"].present && !p["shubha-kartari-lagna"].present);
}

// ---------- Mahapurusha from Moon ----------
{
  // Moon Libra, Mars Capricorn (exaltation, 4th/kendra from Moon)
  const y = byId(expandedYogas(chart({ Moon: 6, Mars: 9 })));
  check("Ruchaka from Moon", y["ruchaka-from-moon"].present);
  const no = byId(expandedYogas(chart({ Moon: 6, Mars: 10 }))); // Aquarius: not own/exalt
  check("Ruchaka from Moon absent without dignity", !no["ruchaka-from-moon"].present);
}

// ---------- Lunar set ----------
{
  const sunapha = byId(expandedYogas(chart({ Moon: 0, Mars: 1, Mercury: 5, Jupiter: 5, Venus: 5, Saturn: 5 })));
  check("Sunapha only", sunapha.sunapha.present && !sunapha.anapha.present && !sunapha.durudhura.present && !sunapha["kemadruma-check"].present);
  const anapha = byId(expandedYogas(chart({ Moon: 0, Venus: 11, Mars: 5, Mercury: 5, Jupiter: 5, Saturn: 5 })));
  check("Anapha only", anapha.anapha.present && !anapha.sunapha.present);
  const duru = byId(expandedYogas(chart({ Moon: 0, Mars: 1, Venus: 11, Mercury: 5, Jupiter: 5, Saturn: 5 })));
  check("Durudhura supersedes Sunapha/Anapha naming", duru.durudhura.present && !duru.sunapha.present && !duru.anapha.present);
  const kem = byId(expandedYogas(chart({ Moon: 0, Mars: 5, Mercury: 5, Jupiter: 5, Venus: 5, Saturn: 5 })));
  check("Kemadruma check positive when isolated", kem["kemadruma-check"].present);
}

// ---------- Saraswati / Lakshmi ----------
{
  // Lagna Aries: Jupiter Sagittarius (9th, own), Venus+Mercury Taurus (2nd)
  const y = byId(expandedYogas(chart({ Jupiter: 8, Venus: 1, Mercury: 1 })));
  check("Saraswati present", y.saraswati.present, y.saraswati.evidence);
  const no = byId(expandedYogas(chart({ Jupiter: 9, Venus: 1, Mercury: 1 }))); // Jupiter Capricorn: debilitation
  check("Saraswati absent when Jupiter weak", !no.saraswati.present);
}
{
  // Lagna Aries: 9th lord Jupiter in Sagittarius (own, 9th), lagna lord Mars in Aries
  const y = byId(expandedYogas(chart({ Jupiter: 8, Mars: 0 })));
  check("Lakshmi present (declared PD form)", y.lakshmi.present, y.lakshmi.evidence);
}

// ---------- Nabhasa subset ----------
{
  const rajju = byId(expandedYogas(chart({ Sun: 0, Moon: 3, Mars: 6, Mercury: 9, Jupiter: 0, Venus: 3, Saturn: 6 })));
  check("Rajju (all movable)", rajju.rajju.present && !rajju.musala.present && !rajju.nala.present);
  const musala = byId(expandedYogas(chart({ Sun: 1, Moon: 4, Mars: 7, Mercury: 10, Jupiter: 1, Venus: 4, Saturn: 7 })));
  check("Musala (all fixed)", musala.musala.present);
  const nala = byId(expandedYogas(chart({ Sun: 2, Moon: 5, Mars: 8, Mercury: 11, Jupiter: 2, Venus: 5, Saturn: 8 })));
  check("Nala (all dual)", nala.nala.present);
  const gola = byId(expandedYogas(chart({ Sun: 4, Moon: 4, Mars: 4, Mercury: 4, Jupiter: 4, Venus: 4, Saturn: 4 })));
  check("Gola pattern (1 sign) suppressed by Musala (all fixed)", !gola.gola.present && gola.musala.present && gola.gola.suppressedBy?.includes("Musala"));
  const yuga = byId(expandedYogas(chart({ Sun: 0, Moon: 1, Mars: 0, Mercury: 1, Jupiter: 0, Venus: 1, Saturn: 0 })));
  check("Yuga (2 signs, no Ashraya)", yuga.yuga.present);
  const shoola = byId(expandedYogas(chart({ Sun: 0, Moon: 1, Mars: 2, Mercury: 0, Jupiter: 1, Venus: 2, Saturn: 0 })));
  check("Shoola (3 signs, no Ashraya)", shoola.shoola.present);
  const supp = byId(expandedYogas(chart({ Sun: 0, Moon: 3, Mars: 6, Mercury: 0, Jupiter: 3, Venus: 6, Saturn: 0 })));
  check("Shoola pattern suppressed by Rajju", supp.rajju.present && !supp.shoola.present && supp.shoola.suppressedBy?.includes("Rajju"));
  check("Nabhasa note carries Varahamihira impossibility + no-interpretation",
    NABHASA_NOTE.includes("Varahamihira") && NABHASA_NOTE.includes("no life/death interpretation"));
}

// ---------- Bhava-yoga subset ----------
{
  // Lagna Aries: 6th lord Mercury in Virgo (6th); 8th lord Mars in Scorpio (8th); 12th lord Jupiter in Pisces (12th)
  const y = byId(expandedYogas(chart({ Mercury: 5, Mars: 7, Jupiter: 11 })));
  check("Harsha/Sarala/Vimala patterns", y["harsha-bhava"].present && y["sarala-bhava"].present && y["vimala-bhava"].present);
  check("bhava-yoga caution vs modern Vipareeta printed", y["harsha-bhava"].evidence.includes("not the modern Vipareeta"));
}

// ---------- Profession panel ----------
{
  // Lagna Aries, 10th Capricorn occupied by its lord Saturn; Moon Taurus
  // (10th from Moon = Aquarius, Venus there); Saturn abs 272 (Capricorn 2deg) -> Capricorn navamsa.
  const p = professionPanel(chart(
    { Saturn: 9, Moon: 1, Venus: 10, Sun: 0 },
    0,
    { absOf: { Saturn: 272, Venus: 305, Sun: 15 } },
  ));
  check("profession: 10th sign/lord/occupant", p.tenthSignName === "Capricorn" && p.tenthLord === "Saturn" && p.planetsIn10thFromLagna.includes("Saturn"));
  check("profession: source person from Lagna (Saturn = servant/subordinate)",
    p.sourcePersons.fromLagna.some((s) => s.planet === "Saturn" && s.person.includes("servant")));
  check("profession: source person from Moon (Venus = wife/partner)",
    p.sourcePersons.fromMoon.some((s) => s.planet === "Venus" && s.person.includes("wife")));
  check("profession: 3 navamsa candidates with occupations",
    p.navamsaCandidates.length === 3 && p.navamsaCandidates[0].navamsaLord === "Saturn" &&
    p.navamsaCandidates[0].occupations.some((o) => o.includes("labour")));
  check("profession: own-country when 10th lord occupies 10th", p.ownVsForeign.verdict === "own-country indication");
  check("profession: karakas Saturn+Mercury", p.karakas.map((k) => k.planet).join() === "Saturn,Mercury");
}
{
  // Lagna Gemini, 10th Pisces, Jupiter in Aries 1deg (navamsa Aries,
  // lord Mars in Gemini aspecting neither Aries nor Pisces) -> foreign.
  const p = professionPanel(chart(
    { Jupiter: 0, Mars: 2, Moon: 3, Sun: 4 },
    2,
    { absOf: { Jupiter: 1, Moon: 100, Sun: 130 } },
  ));
  check("profession: foreign-earning indication (V.9 else-branch)",
    p.ownVsForeign.verdict === "foreign-earning indication", JSON.stringify(p.ownVsForeign));
}

// ---------- Dashakoota ----------
{
  // Known pair: both Moons in Rohini/Taurus (45deg and 50deg).
  const d = dashakoota(45, 50);
  const st = Object.fromEntries(d.poruthams.map((x) => [x.name, x.status]));
  check("dashakoota: 10 poruthams in order",
    d.poruthams.map((x) => x.name).join("|") ===
    "Dinam|Ganam|Mahendram|Stree Deergham|Yoni|Rasi|Rasiyathipathy|Vashyam|Rajju|Vedhai");
  check("dashakoota Rohini/Rohini: Dinam exception pass", st.Dinam === "pass");
  check("dashakoota Rohini/Rohini: Ganam/Yoni/Rasi/Rasiyathipathy/Vashyam/Vedhai pass",
    ["Ganam", "Yoni", "Rasi", "Rasiyathipathy", "Vashyam", "Vedhai"].every((n) => st[n] === "pass"), JSON.stringify(st));
  check("dashakoota Rohini/Rohini: Mahendram/Stree Deergham/Rajju fail",
    st.Mahendram === "fail" && st["Stree Deergham"] === "fail" && st.Rajju === "fail");
  check("dashakoota: chief five named", d.chief.map((x) => x.name).join() === "Dinam,Ganam,Yoni,Rasi,Rajju");
  check("dashakoota: no invented /10 score", !/\/\s*10/.test(d.summaryNote) && d.summaryNote.includes("no score out of ten"));
  check("dashakoota: no 'fatal' wording anywhere", !/fatal/i.test(JSON.stringify(d)));
}
{
  // Ashwini girl (5deg) / Jyeshtha boy (230deg): vedha pair, same Pada rajju.
  const d = dashakoota(5, 230);
  const st = Object.fromEntries(d.poruthams.map((x) => [x.name, x.status]));
  check("dashakoota Ashwini/Jyeshtha: Vedhai fail", st.Vedhai === "fail");
  check("dashakoota Ashwini/Jyeshtha: Rajju fail with neutral caution",
    st.Rajju === "fail" && d.poruthams.find((x) => x.name === "Rajju").evidence.includes("caution"));
}
{
  // Mahendram + Stree Deergham: girl Ashwini, boy Hasta (count 13 -> Mahendram pass, Stree fail at exactly 13)
  const d = dashakoota(5, 165);
  const st = Object.fromEntries(d.poruthams.map((x) => [x.name, x.status]));
  check("dashakoota count-13: Mahendram pass, Stree Deergham fail (beyond 13th required)",
    st.Mahendram === "pass" && st["Stree Deergham"] === "fail", JSON.stringify(st));
}

// ---------- Muhurta activity ----------
{
  const all = Object.values(NAKSHATRA_GROUPS).flat();
  check("muhurta: 7 groups cover 27 nakshatras once", all.length === 27 && new Set(all).size === 27);
  check("muhurta buying Pushya (Kshipra) favourable",
    muhurtaActivity({ nakshatraIdx: 7, moonSign: 3 }, "buying").verdict === "favourable");
  check("muhurta selling Rohini (Dhruva) avoid",
    muhurtaActivity({ nakshatraIdx: 3, moonSign: 1 }, "selling").verdict === "avoid");
  check("muhurta selling Bharani (Ugra) favourable",
    muhurtaActivity({ nakshatraIdx: 1, moonSign: 0 }, "selling").verdict === "favourable");
  check("muhurta shop-opening Bharani (Ugra) avoid",
    muhurtaActivity({ nakshatraIdx: 1, moonSign: 0 }, "shop-opening").verdict === "avoid");
  check("muhurta buying Swati (Chara) neutral",
    muhurtaActivity({ nakshatraIdx: 14, moonSign: 6 }, "buying").verdict === "neutral");
  // Griha pravesh: Rohini favourable; combustion blocks new house, waived for old house.
  check("muhurta griha-pravesh Rohini favourable",
    muhurtaActivity({ nakshatraIdx: 3, moonSign: 1 }, "griha-pravesh").verdict === "favourable");
  check("muhurta griha-pravesh new house + Venus combust avoid",
    muhurtaActivity({ nakshatraIdx: 3, moonSign: 1, venusCombust: true }, "griha-pravesh").verdict === "avoid");
  const oldHouse = muhurtaActivity({ nakshatraIdx: 3, moonSign: 1, venusCombust: true, oldHouse: true }, "griha-pravesh");
  check("muhurta griha-pravesh old-house exception waives combustion",
    oldHouse.verdict === "favourable" && oldHouse.reasons.some((r) => r.text.includes("old-house exception")));
  check("muhurta griha-pravesh occupied 8th avoid",
    muhurtaActivity({ nakshatraIdx: 3, moonSign: 1, house8Occupied: true }, "griha-pravesh").verdict === "avoid");
  // Panchaka: shop-opening, Dhanishta, Moon Aquarius, tithi 2, vara Friday(5)
  // -> (2 + 6 + 23) mod 9 = 4 = Raja -> avoid for occupation.
  const pk = muhurtaActivity({ nakshatraIdx: 22, moonSign: 10, tithi: 2, vara: 5 }, "shop-opening");
  check("muhurta panchaka Raja avoid for shop-opening", pk.verdict === "avoid" && pk.panchaka.type === "Raja", JSON.stringify(pk.panchaka));
  // Griha: Rohini favourable nakshatra but Moon Pisces, tithi 1, vara Friday
  // -> (1 + 6 + 4) mod 9 = 2 = Agni -> avoid for home entry.
  const agni = muhurtaActivity({ nakshatraIdx: 3, moonSign: 11, tithi: 1, vara: 5 }, "griha-pravesh");
  check("muhurta panchaka Agni avoid for griha-pravesh", agni.verdict === "avoid" && agni.panchaka.type === "Agni");
  // Buying in Panchaka range: caution only (no named exception in report).
  const buyPk = muhurtaActivity({ nakshatraIdx: 26, moonSign: 11, tithi: 2, vara: 5 }, "buying");
  check("muhurta buying Revati in Panchaka range stays favourable with caution reason",
    buyPk.verdict === "favourable" && buyPk.reasons.some((r) => r.text.includes("caution")));
  let medicalThrew = false;
  try { muhurtaActivity({ nakshatraIdx: 0 }, "surgery"); } catch { medicalThrew = true; }
  check("muhurta medical/surgery not offered", medicalThrew);
  check("muhurta verdict carries reasons + sources",
    pk.reasons.length >= 2 && pk.reasons.every((r) => r.text && r.source));
}

check("SOURCES exported with all families",
  ["parivartana", "adhi", "kartari", "mahapurushaMoon", "lunar", "saraswati", "lakshmi",
   "nabhasa", "bhavaYoga", "profession", "dashakoota", "muhurtaGroups", "muhurtaTrade",
   "grihaPravesh", "panchaka"].every((k) => typeof SOURCES[k] === "string" && SOURCES[k].length > 10));

console.log(`verify-phase2b: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
