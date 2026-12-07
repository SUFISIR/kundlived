// KundliVed — Phase 5a/6.14: Gun Milan (Ashtakoota) + two-chart deep comparison.
// Port of engine-test/gun_milan.py (verified 2026-12-06 against PyJHora
// Ashtakoota in NORTH_INDIAN mode and jyotipy guna_milan; see
// engine-test/phase5-6-research.md). Variant set used here (printed on the
// matching page, per the transparency rule):
//   Varna: standard element->varna mapping, 1 if boy rank >= girl rank.
//   Vashya: published 5x5 group matrix; Sagittarius/Capricorn split at 15 deg.
//   Tara: Muhurta Chintamani rule, bad taras 3/5/7, 1.5 per good direction.
//   Yoni: full 14x14 published matrix. Maitri: 7x7 sign-lord matrix (values
//   5/4/3/1/0.5/0). Gana: [[6,6,0],[5,6,0],[1,0,6]]. Bhakoota: 0 for
//   distances 2/12/5/9/6/8 else 7 (no cancellations). Nadi: 0 same, else 8.
// Inputs are sidereal Moon longitudes (Lahiri). Everything runs on-device.

export const GM_SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
export const GM_NAKS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada","Uttara Bhadrapada","Revati"];
const SIGN_LORDS = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const LORD_IDX = { Sun: 0, Moon: 1, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5, Saturn: 6 };

const SIGN_VARNA = { Cancer: "Brahmin", Scorpio: "Brahmin", Pisces: "Brahmin", Aries: "Kshatriya", Leo: "Kshatriya", Sagittarius: "Kshatriya", Taurus: "Vaishya", Virgo: "Vaishya", Capricorn: "Vaishya", Gemini: "Shudra", Libra: "Shudra", Aquarius: "Shudra" };
const VARNA_RANK = { Brahmin: 4, Kshatriya: 3, Vaishya: 2, Shudra: 1 };

const VASHYA_WHOLE = { Aries: "Chatushpada", Taurus: "Chatushpada", Gemini: "Manava", Virgo: "Manava", Libra: "Manava", Aquarius: "Manava", Cancer: "Jalachara", Pisces: "Jalachara", Leo: "Vanachara", Scorpio: "Keeta" };
const VASHYA_POINTS = {
  "Chatushpada|Chatushpada": 2, "Chatushpada|Manava": 1, "Chatushpada|Jalachara": 1, "Chatushpada|Vanachara": 1.5, "Chatushpada|Keeta": 1,
  "Manava|Chatushpada": 1, "Manava|Manava": 2, "Manava|Jalachara": 1.5, "Manava|Vanachara": 0, "Manava|Keeta": 1,
  "Jalachara|Chatushpada": 1, "Jalachara|Manava": 1.5, "Jalachara|Jalachara": 2, "Jalachara|Vanachara": 1, "Jalachara|Keeta": 1,
  "Vanachara|Chatushpada": 0, "Vanachara|Manava": 0, "Vanachara|Jalachara": 0, "Vanachara|Vanachara": 2, "Vanachara|Keeta": 0,
  "Keeta|Chatushpada": 1, "Keeta|Manava": 1, "Keeta|Jalachara": 1, "Keeta|Vanachara": 0, "Keeta|Keeta": 2,
};
function vashyaGroup(lon) {
  const sign = GM_SIGNS[Math.floor(lon / 30)]; const deg = lon % 30;
  if (sign === "Sagittarius") return deg < 15 ? "Manava" : "Chatushpada";
  if (sign === "Capricorn") return deg < 15 ? "Chatushpada" : "Jalachara";
  return VASHYA_WHOLE[sign];
}

const YONI_OF_NAK = [0,1,2,3,3,4,5,2,5,6,6,7,8,9,8,9,10,10,4,11,12,11,13,0,13,7,1];
export const YONI_NAMES = ["Horse","Elephant","Sheep","Serpent","Dog","Cat","Rat","Cow","Buffalo","Tiger","Deer","Monkey","Mongoose","Lion"];
const YONI_ARRAY = [
  [4,2,2,3,2,2,2,1,0,1,1,3,2,1],[2,4,3,3,2,2,2,2,3,1,2,3,2,0],
  [2,3,4,2,1,2,1,3,3,1,2,0,3,1],[3,3,2,4,2,1,1,1,1,2,2,2,0,2],
  [2,2,1,2,4,2,1,2,2,1,0,2,1,1],[2,2,2,1,2,4,0,2,2,1,3,3,2,1],
  [2,2,1,1,1,0,4,2,2,2,2,2,1,2],[1,2,3,1,2,2,2,4,3,0,3,2,2,1],
  [0,3,3,1,2,2,2,3,4,1,2,2,2,1],[1,1,1,2,1,1,2,0,1,4,1,1,2,1],
  [1,2,2,2,0,3,2,3,2,1,4,2,2,1],[3,3,0,2,2,3,2,2,2,1,2,4,3,2],
  [2,2,3,0,1,2,1,2,2,2,2,3,4,2],[1,0,1,2,1,1,2,1,1,1,1,2,2,4]];

const MAITRI_ARRAY = [
  [5,5,5,4,5,0,0],[5,5,4,1,4,0.5,0.5],[5,4,5,0.5,5,3,0.5],[4,1,0.5,5,0.5,5,4],
  [5,4,5,0.5,5,0.5,3],[0,0.5,3,5,0.5,5,5],[0,0.5,0.5,4,3,5,5]];

const GANA_OF_NAK = [0,1,2,1,0,1,0,0,2,2,1,1,0,2,0,2,0,2,2,1,1,0,2,2,1,1,0];
export const GANA_NAMES = ["Deva", "Manushya", "Rakshasa"];
const GANA_ARRAY = [[6,6,0],[5,6,0],[1,0,6]];
const NADI_CYCLE = [0,1,2,2,1,0];
export const NADI_NAMES = ["Aadi", "Madhya", "Antya"];

function moonInfo(lon) {
  const signIdx = Math.floor(lon / 30);
  const nak = Math.floor(lon / (360 / 27)) + 1;
  const pada = Math.floor((lon % (360 / 27)) / ((360 / 27) / 4)) + 1;
  return { signIdx, sign: GM_SIGNS[signIdx], nak, nakName: GM_NAKS[nak - 1], pada };
}

// Partner A = first chart entered, Partner B = second chart. (The
// classical texts frame this as bride/groom and some kootas are not
// symmetric; the A->B direction below preserves the classical order.)
const NATURAL_FRIENDS = {
  Sun: ["Moon", "Mars", "Jupiter"], Moon: ["Sun", "Mercury"], Mars: ["Sun", "Moon", "Jupiter"],
  Mercury: ["Sun", "Venus"], Jupiter: ["Sun", "Moon", "Mars"], Venus: ["Mercury", "Saturn"],
  Saturn: ["Mercury", "Venus"],
};
export function gunMilan(girlLon, boyLon) {
  const g = moonInfo(girlLon), b = moonInfo(boyLon);
  const varna = VARNA_RANK[SIGN_VARNA[b.sign]] >= VARNA_RANK[SIGN_VARNA[g.sign]] ? 1 : 0;
  const vashya = VASHYA_POINTS[vashyaGroup(girlLon) + "|" + vashyaGroup(boyLon)];
  // tara number = ((inclusive count - 1) % 9) + 1, count = ((to-from) mod 27)+1
  const taraNum = (from, to) => { const count = (((to - from) % 27) + 27) % 27 + 1; return ((count - 1) % 9) + 1; };
  const tGB = taraNum(g.nak, b.nak), tBG = taraNum(b.nak, g.nak);
  const tara = (tGB !== 3 && tGB !== 5 && tGB !== 7 ? 1.5 : 0) + (tBG !== 3 && tBG !== 5 && tBG !== 7 ? 1.5 : 0);
  const yoni = YONI_ARRAY[YONI_OF_NAK[g.nak - 1]][YONI_OF_NAK[b.nak - 1]];
  const maitri = MAITRI_ARRAY[LORD_IDX[SIGN_LORDS[g.signIdx]]][LORD_IDX[SIGN_LORDS[b.signIdx]]];
  const gana = GANA_ARRAY[GANA_OF_NAK[g.nak - 1]][GANA_OF_NAK[b.nak - 1]];
  const dist = (((b.signIdx - g.signIdx) % 12) + 12) % 12 + 1;
  const bhakoota = [2, 12, 5, 9, 6, 8].includes(dist) ? 0 : 7;
  const nadi = NADI_CYCLE[(g.nak - 1) % 6] === NADI_CYCLE[(b.nak - 1) % 6] ? 0 : 8;
  const scores = [
    { name: "Varna", max: 1, score: varna, note: `Partner A ${SIGN_VARNA[g.sign]}, Partner B ${SIGN_VARNA[b.sign]}`,
      explain: "Broad temperament class from the Moon sign's element; the point is given when Partner B's class ranks equal or higher in the classical order." },
    { name: "Vashya", max: 2, score: vashya, note: `${vashyaGroup(girlLon)} / ${vashyaGroup(boyLon)}`,
      explain: "Mutual attraction and natural give-and-take, from the creature class of each Moon sign (human, quadruped, water-dwelling, wild, insect)." },
    { name: "Tara", max: 3, score: tara, note: `Tara numbers ${tGB} and ${tBG} (3, 5, 7 are not counted)`,
      explain: "The nakshatra distance counted both ways; a direction landing on Tara 3, 5 or 7 (Vipata, Pratyaka, Naidhana) earns nothing." },
    { name: "Yoni", max: 4, score: yoni, note: `${YONI_NAMES[YONI_OF_NAK[g.nak - 1]]} / ${YONI_NAMES[YONI_OF_NAK[b.nak - 1]]}`,
      explain: "The animal symbols of the two birth nakshatras — the classical proxy for physical and instinctive compatibility." },
    { name: "Graha Maitri", max: 5, score: maitri, note: `Moon-sign lords ${SIGN_LORDS[g.signIdx]} / ${SIGN_LORDS[b.signIdx]}`,
      explain: "Friendship between the two Moon-sign lords — how the two ruling minds are said to get along." },
    { name: "Gana", max: 6, score: gana, note: `${GANA_NAMES[GANA_OF_NAK[g.nak - 1]]} / ${GANA_NAMES[GANA_OF_NAK[b.nak - 1]]}`,
      explain: "Temperament type (Deva, Manushya, Rakshasa) of each birth nakshatra." },
    { name: "Bhakoota", max: 7, score: bhakoota, note: `Moon signs are ${dist} apart (Partner A to Partner B)`,
      explain: "The sign distance between the two Moons; distances 2/12, 5/9 and 6/8 are the classical problem positions and score 0." },
    { name: "Nadi", max: 8, score: nadi, note: `${NADI_NAMES[NADI_CYCLE[(g.nak - 1) % 6]]} / ${NADI_NAMES[NADI_CYCLE[(b.nak - 1) % 6]]}`,
      explain: "The pulse class (Aadi, Madhya, Antya) of each birth nakshatra; both partners in the same class score 0." },
  ];
  // Dosha cancellation flags (bhanga). FLAGS ONLY — the printed scores
  // above never change; the flags report the classical exceptions that
  // matching texts apply on top of the raw koota result.
  const nadiPresent = nadi === 0;
  const nadiReasons = [];
  if (g.nak === b.nak && g.pada !== b.pada) nadiReasons.push(`both Moons are in ${g.nakName} but in different padas (${g.pada} and ${b.pada}) — the classical exception for same-nakshatra pairs`);
  if (g.signIdx === b.signIdx && g.nak !== b.nak) nadiReasons.push(`both Moons share the sign ${g.sign} but sit in different nakshatras — a classical exception`);
  const bhakootPresent = bhakoota === 0;
  const bhakootReasons = [];
  const lordG = SIGN_LORDS[g.signIdx], lordB = SIGN_LORDS[b.signIdx];
  if (bhakootPresent && lordG === lordB) bhakootReasons.push(`both Moon signs are ruled by ${lordG} — same-lord pairs are a classical Bhakoot exception`);
  if (bhakootPresent && lordG !== lordB && NATURAL_FRIENDS[lordG]?.includes(lordB) && NATURAL_FRIENDS[lordB]?.includes(lordG)) {
    bhakootReasons.push(`the Moon-sign lords ${lordG} and ${lordB} are mutual natural friends — a classical Bhakoot exception`);
  }
  const flags = {
    nadi: { present: nadiPresent, cancelled: nadiPresent && nadiReasons.length > 0, reasons: nadiReasons },
    bhakoot: { present: bhakootPresent, cancelled: bhakootPresent && bhakootReasons.length > 0, reasons: bhakootReasons },
  };
  return { girl: { ...g, lon: girlLon }, boy: { ...b, lon: boyLon }, scores, flags, total: scores.reduce((s, k) => s + k.score, 0), max: 36 };
}

// --- Phase 6.14: two-chart deep comparison (beyond the score) ---
// chart objects are computeChart() results. Plain-language notes only.
export function deepCompare(a, b, labelA = "Person 1", labelB = "Person 2") {
  const g = (chart, name) => chart.grahas.find((x) => x.name === name);
  const notes = [];
  const moonA = g(a, "Moon"), moonB = g(b, "Moon");
  const distAB = (((moonB.sign - moonA.sign) % 12) + 12) % 12 + 1;
  const distBA = (((moonA.sign - moonB.sign) % 12) + 12) % 12 + 1;
  notes.push({ topic: "Moon (mind and feelings)", text: `${labelA}'s Moon is in ${GM_SIGNS[moonA.sign]}, ${labelB}'s in ${GM_SIGNS[moonB.sign]}. Counted from each other they stand ${distAB} and ${distBA} signs apart. Classical texts read same-element Moon signs as an easier emotional fit.` });
  const venA = g(a, "Venus"), venB = g(b, "Venus");
  notes.push({ topic: "Venus (love and comfort)", text: `Venus is in ${GM_SIGNS[venA.sign]} for ${labelA} and ${GM_SIGNS[venB.sign]} for ${labelB}. Venus shows what each person finds pleasant and how they show affection.` });
  const marA = g(a, "Mars"), marB = g(b, "Mars");
  notes.push({ topic: "Mars (energy and temper)", text: `Mars is in ${GM_SIGNS[marA.sign]} for ${labelA} and ${GM_SIGNS[marB.sign]} for ${labelB}. Two strong Mars placements can mean high energy together and also sharper arguments; the classical note is to give that energy shared work.` });
  const lord7 = (chart) => SIGN_LORDS[(chart.lagna.sign + 6) % 12];
  const l7a = g(a, lord7(a)), l7b = g(b, lord7(b));
  notes.push({ topic: "7th lord (the partner in each chart)", text: `${labelA}'s 7th lord is ${lord7(a)}, placed in ${GM_SIGNS[l7a.sign]} (house ${l7a.house}). ${labelB}'s 7th lord is ${lord7(b)}, placed in ${GM_SIGNS[l7b.sign]} (house ${l7b.house}). Classical reading looks at whether these lords sit in friendly signs and houses.` });
  const same = (x, y) => x === y;
  notes.push({ topic: "Lagna (outlook)", text: `${labelA}'s Lagna is ${GM_SIGNS[a.lagna.sign]} and ${labelB}'s is ${GM_SIGNS[b.lagna.sign]}${same(a.lagna.sign, b.lagna.sign) ? " — the same sign, often read as a similar outlook on daily life." : "."}` });
  return notes;
}
