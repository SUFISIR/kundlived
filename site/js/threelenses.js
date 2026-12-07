/**
 * threelenses.js — Addition 8: "Three Lenses, One Kundli".
 *
 * Hissa 2 (Lal Kitab in plain words), Hissa 3 (Numerology in plain
 * words) and Hissa 4 (Teeno ka Sangam — cross-system synthesis).
 * Hissa 1 is plainreading.js (Vedic/Parashari).
 *
 * SANGAM RULES (the test recomputes these independently):
 * For every graha, collect "points" from three lens families —
 *   vedic: strongest Shadbala · weakest Shadbala · current MD lord ·
 *          current AD lord · exalted or own-sign dignity
 *   ank:   Moolank graha · Bhagyank graha · Lo Shu dominant graha
 *          (highest count in the grid, only when the count is >= 2)
 *   lk:    pakka ghar · exaltation khana · current 35-year-cycle
 *          graha · soya (sleeping) graha
 * A "Jahan sab ek hain" card is created ONLY when a graha's points
 * span >= 2 different lens families. A period difference card is
 * created when the LK cycle graha is neither the MD nor the AD lord.
 * A missing-number card is created for a missing Lo Shu number only
 * when its graha already has at least one point (a real pairing);
 * missing 8 additionally pairs with the 10th-house Bhava Bala rank,
 * which is always a real computed fact about the chart.
 * Nothing is ever forced: few matches -> few cards + a plain note.
 */
import { SIGNS } from "./kundli.js";
import { lkStatus, lkRin, lkCyclePeriods } from "./lalkitab.js";
import { loShu } from "./numerology.js";
import { dignityOf } from "./features.js";
import { SIGN_HI, PLANET_HI, PLANET_ROLE } from "./plainreading.js";

export const NUM_GRAHA = { 1: "Sun", 2: "Moon", 3: "Jupiter", 4: "Rahu", 5: "Mercury", 6: "Venus", 7: "Ketu", 8: "Saturn", 9: "Mars" };
const NAMES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];

/* Plain meaning of each fixed Lal Kitab khana */
const KHANA_PLAIN = [
  { en: "the self, body and life-force (the throne)", hi: "स्वयं, शरीर और जीवन-शक्ति (सिंहासन)" },
  { en: "wealth, family and the earth element", hi: "धन, परिवार और पृथ्वी तत्व" },
  { en: "siblings, courage and one's own effort", hi: "भाई-बहन, साहस और अपना प्रयास" },
  { en: "mother, home and the heart", hi: "माँ, घर और हृदय" },
  { en: "children, learning and wisdom", hi: "संतान, विद्या और बुद्धि" },
  { en: "debts, illness and daily struggles", hi: "कर्ज़, रोग और रोज़ के संघर्ष" },
  { en: "spouse and partnerships", hi: "जीवनसाथी और साझेदारी" },
  { en: "longevity, sudden events and hidden things", hi: "आयु, अचानक घटनाएँ और गुप्त बातें" },
  { en: "fortune, father and elders", hi: "भाग्य, पिता और बुज़ुर्ग" },
  { en: "work, karma and public standing", hi: "काम, कर्म और सार्वजनिक स्थान" },
  { en: "income, gains and the elder brother's house", hi: "आय, लाभ और बड़े भाई का घर" },
  { en: "loss, sleep, foreign places and release", hi: "हानि, नींद, विदेश और मुक्ति" },
];

/* One-line plain meanings for the 6 implemented Rin */
const RIN_PLAIN = [
  { en: "Tradition links this with duties left towards one's ancestors; the classical LK response is serving elders and keeping family rites.", hi: "परंपरा इसे पूर्वजों के प्रति अधूरे कर्तव्यों से जोड़ती है; लाल किताब का शास्त्रीय उत्तर है — बुज़ुर्गों की सेवा और पारिवारिक रीति बनाए रखना।" },
  { en: "Linked with the mother's side; the traditional response is care and respect for one's mother and mother-figures.", hi: "माँ के पक्ष से जुड़ा; पारंपरिक उत्तर है — माँ और माँ-तुल्य स्त्रियों की देखभाल और सम्मान।" },
  { en: "Linked with the spouse's side; the traditional response is fairness and kindness within marriage.", hi: "जीवनसाथी के पक्ष से जुड़ा; पारंपरिक उत्तर है — विवाह में न्याय और मधुरता।" },
  { en: "Linked with siblings; the traditional response is keeping bonds with brothers and sisters in good repair.", hi: "भाई-बहनों से जुड़ा; पारंपरिक उत्तर है — भाई-बहनों से संबंध अच्छे बनाए रखना।" },
  { en: "Linked with one's own past deeds; the traditional response is honest work and keeping promises.", hi: "अपने ही पुराने कर्मों से जुड़ा; पारंपरिक उत्तर है — ईमानदार काम और वचन निभाना।" },
  { en: "Linked with daughters and young girls; the traditional response is kindness and support towards them.", hi: "बेटियों और छोटी लड़कियों से जुड़ा; पारंपरिक उत्तर है — उनके प्रति दया और सहयोग।" },
];

/* One-line plain meanings per number (numerology, modern system) */
const NUM_MEANING = {
  1: { en: "leadership, independence and new starts (Sun)", hi: "नेतृत्व, स्वतंत्रता और नई शुरुआत (सूर्य)" },
  2: { en: "feelings, partnership and patience (Moon)", hi: "भावनाएँ, साझेदारी और धैर्य (चंद्र)" },
  3: { en: "learning, expression and guidance (Jupiter)", hi: "विद्या, अभिव्यक्ति और मार्गदर्शन (गुरु)" },
  4: { en: "order, stability and building slowly (Rahu)", hi: "व्यवस्था, स्थिरता और धीरे-धीरे निर्माण (राहु)" },
  5: { en: "change, movement, speech and trade (Mercury)", hi: "बदलाव, गति, वाणी और व्यापार (बुध)" },
  6: { en: "love, home comforts and responsibility (Venus)", hi: "प्रेम, घर का सुख और ज़िम्मेदारी (शुक्र)" },
  7: { en: "research, intuition and inner seeking (Ketu)", hi: "शोध, अंतर्ज्ञान और आंतरिक खोज (केतु)" },
  8: { en: "work, discipline, money systems and patience (Saturn)", hi: "काम, अनुशासन, धन-व्यवस्था और धैर्य (शनि)" },
  9: { en: "courage, energy and compassion in action (Mars)", hi: "साहस, ऊर्जा और कर्म में करुणा (मंगल)" },
};

export function ageOn(input, now = new Date()) {
  let age = now.getFullYear() - input.year;
  const m = now.getMonth() + 1 - input.month;
  if (m < 0 || (m === 0 && now.getDate() < input.day)) age--;
  return age;
}

export function lkCurrentPeriod(input, now = new Date()) {
  const age = ageOn(input, now);
  return lkCyclePeriods(4).find((p) => age >= p.fromAge && age < p.toAge) || null;
}

export function computeLensFacts(chart, adv, now = new Date()) {
  const rupas = adv.shadbala.rupas, ratios = adv.shadbala.ratios;
  let strongest = 0, weakest = 0;
  for (let p = 1; p <= 6; p++) {
    if (rupas[p] > rupas[strongest]) strongest = p;
    if (ratios[p] < ratios[weakest]) weakest = p;
  }
  const md = chart.vimshottari.mahadashas.find((m) => m.isCurrent);
  const ad = md ? md.antardashas.find((a) => a.isCurrent) : null;
  const { year, month, day } = chart.input;
  const num = loShu(year, month, day);
  const present = [], missing = [];
  for (let n = 1; n <= 9; n++) (num.grid[n] > 0 ? present : missing).push(n);
  const maxCount = Math.max(...present.map((n) => num.grid[n]));
  const dominant = maxCount >= 2 ? present.filter((n) => num.grid[n] === maxCount) : [];
  const bb = adv.bhavaBala.rupas;
  const bhava10Rank = 1 + bb.filter((v) => v > bb[9]).length;
  return {
    strongest: { idx: strongest, name: NAMES[strongest], rupas: rupas[strongest] },
    weakest: { idx: weakest, name: NAMES[weakest], rupas: rupas[weakest], ratio: ratios[weakest] },
    mdLord: md ? md.lord : null, adLord: ad ? ad.lord : null,
    mdStart: md ? md.startDate : null, mdEnd: md ? md.endDate : null, adEnd: ad ? ad.endDate : null,
    lk: lkStatus(chart), rin: lkRin(chart), cycle: lkCurrentPeriod(chart.input, now), age: ageOn(chart.input, now),
    num: { ...num, present, missing, dominant },
    dignity: dignityOf(chart),
    bhava10Rank, bhava10Rupas: bb[9],
  };
}

/* ---------------- Hissa 2 — Lal Kitab in plain words ---------------- */
export function buildLalKitabReading(chart, lang, facts) {
  const hi = lang === "hi";
  const L = (en, h) => (hi ? h : en);
  const pN = (name) => (hi ? PLANET_HI[NAMES.indexOf(name)] : name);
  const st = facts.lk;
  const blocks = [];
  blocks.push({ id: "lk-label", title: L("First, an honest label", "पहले, एक ईमानदार पहचान"), paras: [
    L("Lal Kitab is a 20th-century system (five books, 1939–1952) — it is NOT classical BPHS astrology, and this site keeps the two separate. Its biggest difference: the houses (khanas) are FIXED. Khana 1 is always Aries, khana 2 always Taurus, and so on — your Lagna does not move them.",
      "लाल किताब एक 20वीं सदी की पद्धति है (पाँच पुस्तकें, 1939–1952) — यह शास्त्रीय BPHS ज्योतिष नहीं है, और यह साइट दोनों को अलग रखती है। इसका सबसे बड़ा अंतर: इसके भाव (खाने) स्थिर हैं। खाना 1 हमेशा मेष, खाना 2 हमेशा वृषभ होता है — आपका लग्न इन्हें नहीं बदलता।"),
  ], why: L("System label: Lal Kitab (1952 edition summaries); houses fixed by sign.", "पद्धति पहचान: लाल किताब (1952 संस्करण सारांश); भाव राशि के अनुसार स्थिर।") });

  const rowByName = Object.fromEntries(st.rows.map((r) => [r.name, r]));
  const paras = NAMES.map((name) => {
    const r = rowByName[name];
    const tags = [];
    if (r.pakka) tags.push(L("it is in its Pakka Ghar (its own permanent home — read as settled and strong in this system)", "यह अपने पक्का घर में है (इसका अपना स्थायी घर — इस पद्धति में इसे स्थिर और मज़बूत माना जाता है)"));
    if (r.exalted) tags.push(L("it is in its exaltation khana", "यह अपने उच्च खाने में है"));
    if (st.sleepingPlanets.includes(name)) tags.push(L("Lal Kitab calls it a Soya Graha (sleeping planet — see below)", "लाल किताब इसे सोया ग्रह कहती है (नीचे देखें)"));
    return L(`${pN(name)} sits in khana ${r.khana} (${hi ? SIGN_HI[r.khana - 1] : SIGNS[r.khana - 1]}) — the khana of ${KHANA_PLAIN[r.khana - 1].en}.${tags.length ? " " + tags.join("; ") + "." : ""}`,
             `${pN(name)} खाना ${r.khana} (${SIGN_HI[r.khana - 1]}) में है — यह ${KHANA_PLAIN[r.khana - 1].hi} का खाना है।${tags.length ? " " + tags.join("; ") + "।" : ""}`);
  });
  blocks.push({ id: "lk-khana", title: L("Every graha in its khana", "हर ग्रह अपने खाने में"), paras,
    why: L(`Fixed houses: khana = sign number (Aries = 1). Placements: ${st.rows.map((r) => `${r.name} ${r.khana}`).join(", ")}.`,
           `स्थिर भाव: खाना = राशि क्रमांक (मेष = 1)। स्थितियाँ: ${st.rows.map((r) => `${pN(r.name)} ${r.khana}`).join(", ")}।`) });

  const pakka = st.rows.filter((r) => r.pakka);
  blocks.push({ id: "lk-pakka", title: L("Pakka Ghar — the settled grahas", "पक्का घर — स्थिर ग्रह"), paras: [
    pakka.length
      ? L(`In this system ${pakka.map((r) => `${pN(r.name)} (khana ${r.khana})`).join(", ")} sit in their Pakka Ghar — their permanent home seats. Tradition reads a graha at home as steady: its topics are traditionally handled with less drama.`,
          `इस पद्धति में ${pakka.map((r) => `${pN(r.name)} (खाना ${r.khana})`).join(", ")} अपने पक्का घर में हैं — अपने स्थायी घर में। परंपरा घर में बैठे ग्रह को स्थिर मानती है: इसके विषय पारंपरिक रूप से कम उतार-चढ़ाव से संभलते हैं।`)
      : L("No graha sits in its Pakka Ghar in this chart — in this system, no planet is in its permanent home seat.",
          "इस कुंडली में कोई ग्रह अपने पक्का घर में नहीं है — इस पद्धति में कोई ग्रह अपने स्थायी घर में नहीं बैठा।"),
  ], why: L(`Pakka Ghar table (1952 summary): ${Object.entries({ Sun: [1], Moon: [4], Mars: [3, 8], Mercury: [6, 7], Jupiter: [2, 5, 9], Venus: [7], Saturn: [8, 10, 11], Rahu: [12], Ketu: [6] }).map(([k, v]) => `${k} ${v.join("/")}`).join(", ")}.`,
           `पक्का घर तालिका (1952 सारांश): सूर्य 1, चंद्र 4, मंगल 3/8, बुध 6/7, गुरु 2/5/9, शुक्र 7, शनि 8/10/11, राहु 12, केतु 6।`) });

  blocks.push({ id: "lk-soya", title: L("Soya — the sleeping ones", "सोया — सोए हुए"), paras: [
    L(`Sleeping houses (Soya Ghar): ${st.sleepingHouses.length ? st.sleepingHouses.join(", ") : "none"}. A house sleeps when it is empty and no occupied house aspects it — tradition reads its topics as quiet until something wakes them.`,
      `सोए हुए घर (सोया घर): ${st.sleepingHouses.length ? st.sleepingHouses.join(", ") : "कोई नहीं"}। कोई घर तब सोता है जब वह खाली हो और कोई भरा घर उस पर दृष्टि न डाले — परंपरा इसके विषयों को तब तक शांत मानती है जब तक कुछ उन्हें जगाए नहीं।`),
    L(`Sleeping planets (Soya Graha): ${st.sleepingPlanets.length ? st.sleepingPlanets.map(pN).join(", ") : "none"}. A planet sleeps when the houses its own khana aspects are all empty (a planet in its Pakka Ghar or exaltation khana does not sleep).`,
      `सोए हुए ग्रह (सोया ग्रह): ${st.sleepingPlanets.length ? st.sleepingPlanets.map(pN).join(", ") : "कोई नहीं"}। कोई ग्रह तब सोता है जब उसके खाने की दृष्टि वाले सभी घर खाली हों (पक्का घर या उच्च खाने में बैठा ग्रह नहीं सोता)।`),
  ], why: L(`Lal Kitab house aspects (one-way): 1→7, 4→10 full; 3→9/11, 5→9 half; 2→6, 6→12, 8→2 quarter.`,
           `लाल किताब भाव-दृष्टि (एकतरफ़ा): 1→7, 4→10 पूर्ण; 3→9/11, 5→9 आधी; 2→6, 6→12, 8→2 चौथाई।`) });

  blocks.push({ id: "lk-teva", title: L("Teva patterns", "टेवा प्रतिरूप"), paras: [
    L(`Andha Teva (enemy grahas together in khana 10): ${st.andhaTeva ? "PRESENT in this chart" : "absent in this chart"}. Ratandha Teva (Sun in khana 4 with Saturn in khana 7): ${st.ratandhaTeva ? "PRESENT in this chart" : "absent in this chart"}. These are pattern labels from the books, not predictions.`,
      `अंधा टेवा (खाना 10 में शत्रु ग्रह एक साथ): इस कुंडली में ${st.andhaTeva ? "मौजूद है" : "मौजूद नहीं है"}। रतांधा टेवा (खाना 4 में सूर्य के साथ खाना 7 में शनि): इस कुंडली में ${st.ratandhaTeva ? "मौजूद है" : "मौजूद नहीं है"}। ये पुस्तकों के प्रतिरूप-नाम हैं, भविष्यवाणियाँ नहीं।`),
  ], why: L("Teva tests run on the fixed-khana placements above.", "टेवा परीक्षण ऊपर की स्थिर-खाना स्थितियों पर चलते हैं।") });

  blocks.push({ id: "lk-rin", title: L("The six Rin (debts)", "छह ऋण"), paras:
    facts.rin.map((r, i) => L(`${r.name.split(" (")[0]} — ${r.present ? "shown as PRESENT" : "not present"} in this chart. ${RIN_PLAIN[i].en}`,
                               `${r.name.split(" (")[0]} — इस कुंडली में ${r.present ? "मौजूद बताया गया है" : "मौजूद नहीं है"}। ${RIN_PLAIN[i].hi}`)),
    why: L(`Rules (1952 summaries): ${facts.rin.map((r) => r.rule).join(" · ")}. Only 6 of the 9 Rin are implemented — the other 3 could not be sourced consistently, and the site says so rather than inventing them.`,
           `नियम (1952 सारांश) लाल किताब अनुभाग की तालिका में दिए हैं। 9 में से केवल 6 ऋण लागू किए गए हैं — बाक़ी 3 लगातार स्रोतों में नहीं मिले, और साइट उन्हें गढ़ने के बजाय यह बात कहती है।`) });

  if (facts.cycle) {
    const c = facts.cycle;
    blocks.push({ id: "lk-cycle", title: L("Your current 35-year cycle period", "आपका वर्तमान 35-वर्षीय चक्र काल"), paras: [
      L(`Lal Kitab runs life in a repeating 35-year cycle of graha periods. At your age (${facts.age}), you are in the ${pN(c.name)} period (ages ${c.fromAge}–${c.toAge}). ${pN(c.name)} stands for ${PLANET_ROLE[NAMES.indexOf(c.name)][hi ? "hi" : "en"]} — tradition reads these years as coloured by that graha's topics.`,
        `लाल किताब जीवन को ग्रह-कालों के दोहराते 35-वर्षीय चक्र में चलाती है। आपकी आयु (${facts.age}) पर आप ${pN(c.name)} काल में हैं (आयु ${c.fromAge}–${c.toAge})। ${pN(c.name)} ${PLANET_ROLE[NAMES.indexOf(c.name)].hi} का प्रतीक है — परंपरा इन वर्षों को उसी ग्रह के विषयों से रंगा मानती है।`),
    ], why: L(`Cycle order: Saturn 6, Rahu 6, Ketu 3, Jupiter 6, Sun 2, Moon 1, Venus 3, Mars 6, Mercury 2 (= 35 years), repeating. Age ${facts.age} falls in ${c.name} ${c.fromAge}–${c.toAge}.`,
             `चक्र क्रम: शनि 6, राहु 6, केतु 3, गुरु 6, सूर्य 2, चंद्र 1, शुक्र 3, मंगल 6, बुध 2 (= 35 वर्ष), दोहराता हुआ। आयु ${facts.age} ${pN(c.name)} ${c.fromAge}–${c.toAge} में आती है।`) });
  }

  const moon = chart.grahas.find((g) => g.name === "Moon");
  if (moon.boundaryDist < 1) {
    blocks.push({ id: "lk-sandhi", title: L("An honest note (Sandhi)", "एक ईमानदार नोट (संधि)"), paras: [
      L(`This reading uses your Moon in ${SIGNS[moon.sign]} (khana ${moon.sign + 1}). Your Moon sits very close to that sign's edge — a birth time different by a few minutes could move it to the next khana, so treat the Moon's Lal Kitab lines as less certain.`,
        `यह पाठ आपके चंद्र को ${SIGN_HI[moon.sign]} (खाना ${moon.sign + 1}) में लेकर चलता है। आपका चंद्र उस राशि के किनारे के बहुत पास है — जन्म-समय में कुछ मिनट का अंतर इसे अगले खाने में ले जा सकता है, इसलिए चंद्र की लाल किताब पंक्तियों को कम निश्चित मानें।`),
    ], why: L(`Moon at ${moon.degree.toFixed(2)}° of ${SIGNS[moon.sign]} — ${moon.boundaryDist.toFixed(2)}° from the sign edge.`,
             `चंद्र ${SIGN_HI[moon.sign]} में ${moon.degree.toFixed(2)}° पर — राशि किनारे से ${moon.boundaryDist.toFixed(2)}° दूर।`) });
  }
  return blocks;
}

/* ---------------- Hissa 3 — Numerology in plain words ---------------- */
export function buildNumerologyReading(chart, lang, facts) {
  const hi = lang === "hi";
  const L = (en, h) => (hi ? h : en);
  const pN = (name) => (hi ? PLANET_HI[NAMES.indexOf(name)] : name);
  const n = facts.num;
  const { year, month, day } = chart.input;
  const dayDigits = String(day).split("").join(" + ");
  const allDigits = n.digitString.split("").join(" + ");
  const digitSum = n.digitString.split("").reduce((a, c) => a + Number(c), 0);
  const blocks = [];
  blocks.push({ id: "num-label", title: L("First, an honest label", "पहले, एक ईमानदार पहचान"), paras: [
    L("Numerology here is a MODERN system (with roots in the Chinese Lo Shu square) — it is not classical Vedic astrology. Only arithmetic is involved, and every sum is printed so you can re-add the digits yourself.",
      "यहाँ की अंक-ज्योतिष एक आधुनिक पद्धति है (जड़ें चीनी लो शु वर्ग में) — यह शास्त्रीय वैदिक ज्योतिष नहीं है। इसमें सिर्फ़ अंकगणित है, और हर जोड़ छापा गया है ताकि आप ख़ुद अंक फिर से जोड़कर देख सकें।"),
  ], why: L(`Birth date used: ${day}/${month}/${year}.`, `प्रयुक्त जन्म-तिथि: ${day}/${month}/${year}।`) });

  blocks.push({ id: "num-moolank", title: L(`Moolank (root number): ${n.moolank}`, `मूलांक: ${n.moolank}`), paras: [
    L(`Your Moolank comes from your birth day: ${day} → ${dayDigits} = ${String(day).split("").reduce((a, c) => a + Number(c), 0)}${n.moolank !== String(day).split("").reduce((a, c) => a + Number(c), 0) ? ` → ${n.moolank}` : ""}. Its graha is ${pN(NUM_GRAHA[n.moolank])}. In this system the Moolank shows your basic nature — it stands for ${NUM_MEANING[n.moolank].en}.`,
      `आपका मूलांक आपके जन्म-दिन से आता है: ${day} → ${dayDigits} = ${String(day).split("").reduce((a, c) => a + Number(c), 0)}${n.moolank !== String(day).split("").reduce((a, c) => a + Number(c), 0) ? ` → ${n.moolank}` : ""}। इसका ग्रह ${pN(NUM_GRAHA[n.moolank])} है। इस पद्धति में मूलांक आपका मूल स्वभाव दिखाता है — यह ${NUM_MEANING[n.moolank].hi} का प्रतीक है।`),
  ], why: L(`Moolank = digital root of the birth day (${day}). Graha mapping: 1 Sun, 2 Moon, 3 Jupiter, 4 Rahu, 5 Mercury, 6 Venus, 7 Ketu, 8 Saturn, 9 Mars.`,
           `मूलांक = जन्म-दिन (${day}) का अंक-मूल। ग्रह मानचित्र: 1 सूर्य, 2 चंद्र, 3 गुरु, 4 राहु, 5 बुध, 6 शुक्र, 7 केतु, 8 शनि, 9 मंगल।`) });

  blocks.push({ id: "num-bhagyank", title: L(`Bhagyank (destiny number): ${n.bhagyank}`, `भाग्यांक: ${n.bhagyank}`), paras: [
    L(`Your Bhagyank comes from the whole birth date: ${allDigits} = ${digitSum} → ${n.bhagyank}. Its graha is ${pN(NUM_GRAHA[n.bhagyank])}. In this system the Bhagyank shows the direction life keeps pulling you towards — it stands for ${NUM_MEANING[n.bhagyank].en}.`,
      `आपका भाग्यांक पूरी जन्म-तिथि से आता है: ${allDigits} = ${digitSum} → ${n.bhagyank}। इसका ग्रह ${pN(NUM_GRAHA[n.bhagyank])} है। इस पद्धति में भाग्यांक वह दिशा दिखाता है जिधर जीवन आपको खींचता रहता है — यह ${NUM_MEANING[n.bhagyank].hi} का प्रतीक है।`),
  ], why: L(`Bhagyank = digital root of ${digitSum} (sum of all digits of ${n.digitString}).`,
           `भाग्यांक = ${digitSum} का अंक-मूल (${n.digitString} के सभी अंकों का योग)।`) });

  blocks.push({ id: "num-loshu", title: L("Your Lo Shu grid", "आपका लो शु वर्ग"), paras: [
    L(`The grid below is built from the digits of your birth date, plus your Moolank and Bhagyank joining it. Present numbers: ${n.present.map((x) => `${x} (×${n.grid[x]})`).join(", ")}. Missing numbers: ${n.missing.length ? n.missing.join(", ") : "none — every number 1–9 appears"}.`,
      `नीचे का वर्ग आपकी जन्म-तिथि के अंकों से बना है, और मूलांक व भाग्यांक भी इसमें जुड़ते हैं। मौजूद अंक: ${n.present.map((x) => `${x} (×${n.grid[x]})`).join(", ")}। ग़ायब अंक: ${n.missing.length ? n.missing.join(", ") : "कोई नहीं — 1–9 सभी अंक मौजूद हैं"}।`),
    ...n.present.map((x) => L(`Number ${x} present (×${n.grid[x]}) — ${NUM_MEANING[x].en}; its graha is ${pN(NUM_GRAHA[x])}.`,
                              `अंक ${x} मौजूद है (×${n.grid[x]}) — ${NUM_MEANING[x].hi}; इसका ग्रह ${pN(NUM_GRAHA[x])} है।`)),
    ...n.missing.map((x) => L(`Number ${x} missing — in this system its absence is read as a quieter corner: ${NUM_MEANING[x].en} (graha ${pN(NUM_GRAHA[x])}).`,
                              `अंक ${x} ग़ायब है — इस पद्धति में इसकी अनुपस्थिति एक शांत कोना मानी जाती है: ${NUM_MEANING[x].hi} (ग्रह ${pN(NUM_GRAHA[x])})।`)),
  ], why: L(`Digits counted from ${n.digitString}, with Moolank ${n.moolank} and Bhagyank ${n.bhagyank} each added once. Layout is the classical Lo Shu square (every row, column and diagonal sums to 15).`,
           `अंक ${n.digitString} से गिने गए, मूलांक ${n.moolank} और भाग्यांक ${n.bhagyank} एक-एक बार जोड़े गए। विन्यास शास्त्रीय लो शु वर्ग है (हर पंक्ति, स्तंभ और विकर्ण का योग 15)।`) });
  return blocks;
}

/* ---------------- Hissa 4 — Teeno ka Sangam ---------------- */
export function computePoints(chart, adv, facts) {
  // Returns { [planetName]: [{lens, en, hi}] } following the rules in
  // the file header. Fact strings are kept bilingual for the cards.
  const pts = {};
  const add = (name, lens, en, h) => { (pts[name] ??= []).push({ lens, en, hi: h }); };
  const pN = (name, hi) => (hi ? PLANET_HI[NAMES.indexOf(name)] : name);
  add(facts.strongest.name, "vedic",
    `Vedic: strongest Shadbala graha (${facts.strongest.rupas.toFixed(2)} rupas)`,
    `वैदिक: सबसे मज़बूत षड्बल ग्रह (${facts.strongest.rupas.toFixed(2)} रूप)`);
  add(facts.weakest.name, "vedic",
    `Vedic: weakest Shadbala graha (${facts.weakest.rupas.toFixed(2)} rupas, ratio ${facts.weakest.ratio.toFixed(2)})`,
    `वैदिक: सबसे कमज़ोर षड्बल ग्रह (${facts.weakest.rupas.toFixed(2)} रूप, अनुपात ${facts.weakest.ratio.toFixed(2)})`);
  if (facts.mdLord) add(facts.mdLord, "vedic", `Vedic: current Mahadasha lord`, `वैदिक: वर्तमान महादशा स्वामी`);
  if (facts.adLord) add(facts.adLord, "vedic", `Vedic: current Antardasha lord`, `वैदिक: वर्तमान अंतर्दशा स्वामी`);
  for (let p = 0; p <= 6; p++) {
    const d = facts.dignity[p];
    if (d && (d.label === "Exalted (Uchcha)" || d.label === "Own sign (Swakshetra)")) {
      add(NAMES[p], "vedic", `Vedic: ${d.label} in ${SIGNS[chart.grahas[p].sign]}`, `वैदिक: ${d.label} — ${SIGN_HI[chart.grahas[p].sign]} में`);
    }
  }
  add(NUM_GRAHA[facts.num.moolank], "ank", `Numerology: Moolank ${facts.num.moolank}`, `अंक: मूलांक ${facts.num.moolank}`);
  add(NUM_GRAHA[facts.num.bhagyank], "ank", `Numerology: Bhagyank ${facts.num.bhagyank}`, `अंक: भाग्यांक ${facts.num.bhagyank}`);
  for (const n of facts.num.dominant) add(NUM_GRAHA[n], "ank",
    `Numerology: Lo Shu dominant number ${n} (×${facts.num.grid[n]})`, `अंक: लो शु प्रधान अंक ${n} (×${facts.num.grid[n]})`);
  for (const r of facts.lk.rows) {
    if (r.pakka) add(r.name, "lk", `Lal Kitab: Pakka Ghar (khana ${r.khana})`, `लाल किताब: पक्का घर (खाना ${r.khana})`);
    if (r.exalted) add(r.name, "lk", `Lal Kitab: exaltation khana (${r.khana})`, `लाल किताब: उच्च खाना (${r.khana})`);
  }
  if (facts.cycle) add(facts.cycle.name, "lk",
    `Lal Kitab: current 35-year cycle graha (ages ${facts.cycle.fromAge}–${facts.cycle.toAge})`,
    `लाल किताब: वर्तमान 35-वर्षीय चक्र ग्रह (आयु ${facts.cycle.fromAge}–${facts.cycle.toAge})`);
  for (const name of facts.lk.sleepingPlanets) {
    const r = facts.lk.rows.find((x) => x.name === name);
    add(name, "lk", `Lal Kitab: Soya Graha (sleeping, khana ${r ? r.khana : "?"})`, `लाल किताब: सोया ग्रह (खाना ${r ? r.khana : "?"})`);
  }
  return pts;
}

export function buildSangam(chart, adv, lang, facts) {
  const hi = lang === "hi";
  const L = (en, h) => (hi ? h : en);
  const pN = (name) => (hi ? PLANET_HI[NAMES.indexOf(name)] : name);
  const pts = computePoints(chart, adv, facts);
  const cards = [];
  for (const name of NAMES) {
    const list = pts[name] || [];
    const lenses = new Set(list.map((x) => x.lens));
    if (lenses.size >= 2) {
      cards.push({ graha: name, kind: "same",
        title: L(`${name} — where the lenses agree`, `${pN(name)} — जहाँ सब एक हैं`),
        paras: [L(`Three different systems, read separately, keep pointing at ${pN(name)}: ${list.map((x) => x.en.replace(/^(Vedic|Numerology|Lal Kitab): /, "")).join("; ")}. ${pN(name)} stands for ${PLANET_ROLE[NAMES.indexOf(name)][hi ? "hi" : "en"]} — when independent lenses converge like this, tradition treats the graha as a headline of the chart. This is a pattern across systems, not a promise about events.`,
                  `तीन अलग-अलग पद्धतियाँ, अलग-अलग पढ़ने पर, बार-बार ${pN(name)} की ओर इशारा करती हैं: ${list.map((x) => x.hi.replace(/^(वैदिक|अंक|लाल किताब): /, "")).join("; ")}। ${pN(name)} ${PLANET_ROLE[NAMES.indexOf(name)].hi} का प्रतीक है — जब स्वतंत्र नज़रिए इस तरह मिलते हैं, तो परंपरा उस ग्रह को कुंडली का मुख्य बिंदु मानती है। यह पद्धतियों के बीच का प्रतिरूप है, घटनाओं का वादा नहीं।`)],
        facts: list.map((x) => (hi ? x.hi : x.en)) });
    }
  }
  // Period difference card
  if (facts.cycle && facts.mdLord && facts.cycle.name !== facts.mdLord && facts.cycle.name !== facts.adLord) {
    cards.push({ graha: null, kind: "diff",
      title: L("The current period — two viewpoints", "वर्तमान काल — दो नज़रिए"),
      paras: [L(`Here the systems honestly differ. The Vedic Vimshottari clock puts you in ${pN(facts.mdLord)} Mahadasha with ${pN(facts.adLord)} Antardasha, while the Lal Kitab 35-year cycle puts you in a ${pN(facts.cycle.name)} period (ages ${facts.cycle.fromAge}–${facts.cycle.toAge}). Neither cancels the other — they are two different clocks, and this reading shows both rather than forcing them to agree.`,
                `यहाँ पद्धतियाँ ईमानदारी से अलग हैं। वैदिक विंशोत्तरी घड़ी आपको ${pN(facts.mdLord)} महादशा और ${pN(facts.adLord)} अंतर्दशा में रखती है, जबकि लाल किताब का 35-वर्षीय चक्र आपको ${pN(facts.cycle.name)} काल में रखता है (आयु ${facts.cycle.fromAge}–${facts.cycle.toAge})। कोई एक दूसरे को रद्द नहीं करता — ये दो अलग घड़ियाँ हैं, और यह पाठ दोनों को दिखाता है, ज़बरदस्ती मिलाता नहीं।`)],
      facts: [L(`Vedic: Mahadasha ${facts.mdLord}, Antardasha ${facts.adLord}`, `वैदिक: महादशा ${pN(facts.mdLord)}, अंतर्दशा ${pN(facts.adLord)}`),
              L(`Lal Kitab: cycle period ${facts.cycle.name} (ages ${facts.cycle.fromAge}–${facts.cycle.toAge}), your age ${facts.age}`, `लाल किताब: चक्र काल ${pN(facts.cycle.name)} (आयु ${facts.cycle.fromAge}–${facts.cycle.toAge}), आपकी आयु ${facts.age}`)] });
  }
  // Missing-number cards (only with a real pairing)
  for (const n of facts.num.missing) {
    const g = NUM_GRAHA[n];
    const list = pts[g] || [];
    const extra = [];
    if (n === 8) extra.push(L(`Computed pairing: the 10th house (work) Bhava Bala ranks #${facts.bhava10Rank} of 12 in this chart (${facts.bhava10Rupas.toFixed(2)} rupas) — the work-house strength is a real chart fact to set beside Saturn's missing number.`,
                              `परिकलित जोड़: 10वाँ भाव (काम) भाव-बल में इस कुंडली के 12 भावों में #${facts.bhava10Rank} स्थान पर है (${facts.bhava10Rupas.toFixed(2)} रूप) — काम-भाव की यह शक्ति शनि के ग़ायब अंक के साथ रखने योग्य असली कुंडली-तथ्य है।`));
    if (list.length || extra.length) {
      cards.push({ graha: g, kind: "missing",
        title: L(`Missing number ${n} — and ${g}`, `ग़ायब अंक ${n} — और ${pN(g)}`),
        paras: [L(`Number ${n} does not appear in your Lo Shu grid. Its graha is ${pN(g)}, and ${pN(g)} is not silent in the rest of your chart${list.length ? `: ${list.map((x) => x.en).join("; ")}` : ""}. Read together — with the honesty that a missing number alone proves nothing — the pairing simply says: the ${NUM_MEANING[n].en} corner is one this chart keeps returning to through ${pN(g)}.`,
                  `अंक ${n} आपके लो शु वर्ग में नहीं आता। इसका ग्रह ${pN(g)} है, और ${pN(g)} आपकी बाक़ी कुंडली में शांत नहीं है${list.length ? `: ${list.map((x) => x.hi).join("; ")}` : ""}। साथ पढ़ने पर — इस ईमानदारी के साथ कि अकेला ग़ायब अंक कुछ सिद्ध नहीं करता — यह जोड़ बस इतना कहता है: ${NUM_MEANING[n].hi} वाला कोना वह है जिस पर यह कुंडली ${pN(g)} के ज़रिए बार-बार लौटती है।`),
                 ...extra],
        facts: [...list.map((x) => (hi ? x.hi : x.en)), ...(n === 8 ? [L(`Bhava Bala: 10th house rank #${facts.bhava10Rank}/12 (${facts.bhava10Rupas.toFixed(2)} rupas)`, `भाव बल: 10वाँ भाव स्थान #${facts.bhava10Rank}/12 (${facts.bhava10Rupas.toFixed(2)} रूप)`)] : [])] });
    }
  }
  const sameCount = cards.filter((c) => c.kind === "same").length;
  return { cards, fewNote: sameCount < 2, points: pts };
}
