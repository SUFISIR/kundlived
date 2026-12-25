// KundliVed — Phase B2: Weekly / Monthly / Yearly rashifal.
//
// Everything shown is derived from REAL transit data computed by the
// same gochar engine as the Daily page: sign positions at the period
// start and every sign ingress inside the period (bisected on the
// engine's own longitudes). For each Moon sign, the text is assembled
// from template themes keyed to the ACTUAL house each graha occupies
// from that sign — so two signs receive different text exactly when
// their transit facts differ. Framing is the site's standing one:
// general classical themes from actual transits — tendencies, not
// promises. No guarantees, no death/health/legal predictions.

import { SIGNS, norm360 } from "./kundli.js";
import { transitRowsAt, jdForLocalCivil } from "./daily.js";
import { SIGNS_HI, PLANETS_HI, NAKSHATRAS_HI } from "./i18n.js";

const BODIES = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const SLOW = ["Saturn", "Jupiter", "Rahu", "Ketu"];

const houseFrom = (planetSign, moonSign) => (((planetSign - moonSign) % 12) + 12) % 12 + 1;

// Classical house themes per slow graha (general tendencies only).
const SATURN_HOUSE = [
  "Saturn transits your 1st house — the peak of Sade Sati: a demanding, slow-building period in the classical reading; steady work over speed",
  "Saturn transits your 2nd house — family resources and savings ask for patience and plain accounting",
  "Saturn transits your 3rd house — effort and initiative are favoured; results come through your own exertion",
  "Saturn transits your 4th house — Dhaiya (Kantaka Shani): home and peace of mind need deliberate care and rest",
  "Saturn transits your 5th house — study, children and speculation move slowly; the tradition counsels patience",
  "Saturn transits your 6th house — classically a strong Saturn: work, routine and overcoming rivals and debts",
  "Saturn transits your 7th house — partnerships move at Saturn's pace; commitments are tested for durability",
  "Saturn transits your 8th house — Dhaiya (Ashtama Shani): a cautious period in the classical reading; keep papers, rest and routines in order",
  "Saturn transits your 9th house — elders, teachers and long plans meet delays; perseverance is the theme",
  "Saturn transits your 10th house — career effort is heavy but visible; reputation is built slowly",
  "Saturn transits your 11th house — gains through networks and steady work are classically favoured",
  "Saturn transits your 12th house — Sade Sati begins (first phase): spending control and quiet, regular habits help",
];
const JUPITER_HOUSE = [
  "Jupiter transits your 1st house — classically supportive for confidence, guidance and new starts",
  "Jupiter transits your 2nd house — family, speech and savings are classically favoured",
  "Jupiter transits your 3rd house — a mixed Jupiter: effort is needed; short journeys and siblings feature",
  "Jupiter transits your 4th house — home and inner steadiness are classically supported",
  "Jupiter transits your 5th house — classically one of Jupiter's best: study, children and creative work favoured",
  "Jupiter transits your 6th house — a working Jupiter: health routines and service ask for attention",
  "Jupiter transits your 7th house — partnerships and alliances are classically favoured",
  "Jupiter transits your 8th house — a quiet Jupiter: joint resources and research; keep expectations measured",
  "Jupiter transits your 9th house — classically excellent: teachers, dharma and long-term plans favoured",
  "Jupiter transits your 10th house — work and standing are classically supported",
  "Jupiter transits your 11th house — classically strong for gains, friends and networks",
  "Jupiter transits your 12th house — a reflective Jupiter: charity, rest and behind-the-scenes work",
];
const RAHU_HOUSE = [
  "Rahu transits your 1st house — ambition and self-image run high in the classical reading; keep counsel before big leaps",
  "Rahu transits your 2nd house — appetite around money and speech grows; the tradition counsels measured words",
  "Rahu transits your 3rd house — classically bold: initiative, media and siblings feature strongly",
  "Rahu transits your 4th house — restlessness at home; changes of place are a theme",
  "Rahu transits your 5th house — speculation and romance run hot in the classical reading; think twice",
  "Rahu transits your 6th house — classically a strong Rahu for competition and overcoming opposition",
  "Rahu transits your 7th house — partnerships carry unusual intensity; choose allies carefully",
  "Rahu transits your 8th house — sudden turns around shared resources; keep documents in order",
  "Rahu transits your 9th house — questioning of beliefs and long journeys are themes",
  "Rahu transits your 10th house — career ambition is amplified; visibility cuts both ways",
  "Rahu transits your 11th house — classically strong for gains and large networks",
  "Rahu transits your 12th house — foreign links, expenses and retreat are themes; guard sleep",
];
const KETU_HOUSE = [
  "Ketu transits your 1st house — a detached, inward tone toward the self in the classical reading",
  "Ketu transits your 2nd house — detachment around possessions; speech turns blunt",
  "Ketu transits your 3rd house — quiet courage; siblings and short trips take a back seat",
  "Ketu transits your 4th house — detachment at home; an unsettled base is a theme",
  "Ketu transits your 5th house — creative and study matters turn inward; speculation is not favoured",
  "Ketu transits your 6th house — classically workable: routine, service and clearing old matters",
  "Ketu transits your 7th house — distance or unusual turns in partnerships are a theme",
  "Ketu transits your 8th house — research, occult interests and sudden changes feature",
  "Ketu transits your 9th house — faith is questioned and rebuilt; pilgrimage and study feature",
  "Ketu transits your 10th house — career detachment; work behind the scenes is favoured",
  "Ketu transits your 11th house — gains feel uneven; networks thin and reform",
  "Ketu transits your 12th house — classically a moksha-leaning Ketu: retreat, rest and spiritual practice favoured",
];
const THEME = { Saturn: SATURN_HOUSE, Jupiter: JUPITER_HOUSE, Rahu: RAHU_HOUSE, Ketu: KETU_HOUSE };

function ingresses(engine, body, jdStart, jdEnd) {
  // Daily scan + bisection on the body's sidereal longitude crossing
  // a sign boundary. Nodes move retrograde — handled by watching the
  // sign index change in either direction.
  const absAt = (jd) => transitRowsAt(engine, jd).find((r) => r.name === body).abs;
  const out = [];
  let t0 = jdStart, a0 = absAt(t0), s0 = Math.floor(a0 / 30);
  for (let t1 = jdStart + 1; t1 <= jdEnd + 1e-9; t1 += 1) {
    const tt = Math.min(t1, jdEnd);
    const a1 = absAt(tt), s1 = Math.floor(a1 / 30);
    if (s1 !== s0) {
      const boundary = ((s0 + (s1 > s0 || (s0 === 11 && s1 === 0) ? 1 : 0)) * 30) % 360;
      const dist = (jd) => { const x = norm360(absAt(jd) - boundary); return x > 180 ? x - 360 : x; };
      let lo = t0, hi = tt;
      const dLo = dist(lo);
      for (let i = 0; i < 42; i++) {
        const mid = (lo + hi) / 2;
        if ((dist(mid) < 0) === (dLo < 0)) lo = mid; else hi = mid;
      }
      out.push({ body, jd: (lo + hi) / 2, fromSign: s0, toSign: s1 });
      a0 = a1; s0 = s1;
    }
    t0 = tt;
  }
  return out;
}

const isoOf = (engine, jd, tz) => {
  const loc = engine.jdToLocalDate(jd, tz); // jdToLocalDate applies the tz shift itself
  return `${loc.year}-${String(loc.month).padStart(2, "0")}-${String(Math.floor(loc.day)).padStart(2, "0")}`;
};

/**
 * periodRashifal(engine, kind, anchor {y,m,d}, tzOffsetMinutes)
 * kind: "weekly" | "monthly" | "yearly". Returns per-sign facts + text.
 */
export function periodRashifal(engine, kind, anchor, tzOffsetMinutes) {
  const tz = tzOffsetMinutes;
  let start, end, label;
  if (kind === "weekly") {
    const dow = new Date(Date.UTC(anchor.y, anchor.m - 1, anchor.d)).getUTCDay(); // 0 Sun
    const back = (dow + 6) % 7; // to Monday
    const s = new Date(Date.UTC(anchor.y, anchor.m - 1, anchor.d - back));
    start = { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1, d: s.getUTCDate() };
    const e = new Date(s.getTime() + 6 * 86400000);
    end = { y: e.getUTCFullYear(), m: e.getUTCMonth() + 1, d: e.getUTCDate() };
    label = "Week";
  } else if (kind === "monthly") {
    start = { y: anchor.y, m: anchor.m, d: 1 };
    const last = new Date(Date.UTC(anchor.y, anchor.m, 0)).getUTCDate();
    end = { y: anchor.y, m: anchor.m, d: last };
    label = "Month";
  } else {
    start = { y: anchor.y, m: 1, d: 1 };
    end = { y: anchor.y, m: 12, d: 31 };
    label = "Year";
  }
  const jdStart = jdForLocalCivil(engine, start.y, start.m, start.d, 12, tz);
  const jdEnd = jdForLocalCivil(engine, end.y, end.m, end.d, 12, tz);
  const startRows = transitRowsAt(engine, jdStart);
  const posAtStart = {};
  for (const r of startRows) posAtStart[r.name] = r;

  const allIng = [];
  for (const b of BODIES) {
    if (b === "Moon") continue;
    allIng.push(...ingresses(engine, b, jdStart, jdEnd));
  }
  allIng.sort((a, b2) => a.jd - b2.jd);

  // Moon's path: weekly = sign per day; monthly/yearly = its ingresses count + dates (monthly only).
  const moonDays = [];
  if (kind === "weekly") {
    for (let i = 0; i < 7; i++) {
      const jd = jdStart + i;
      moonDays.push(transitRowsAt(engine, jd).find((r) => r.name === "Moon").sign);
    }
  }
  const moonIng = kind === "monthly" ? ingresses(engine, "Moon", jdStart, jdEnd) : [];

  const rows = [];
  for (let s = 0; s < 12; s++) {
    const facts = [];
    for (const p of SLOW) {
      facts.push({ planet: p, sign: posAtStart[p].sign, house: houseFrom(posAtStart[p].sign, s) });
    }
    const sunHouse = houseFrom(posAtStart.Sun.sign, s);
    const ingFacts = allIng.map((g) => ({
      planet: g.body, dateISO: isoOf(engine, g.jd, tz), toSign: g.toSign, house: houseFrom(g.toSign, s),
    }));
    const moonHouses = kind === "weekly" ? [...new Set(moonDays.map((ms) => houseFrom(ms, s)))] : null;

    const parts = [];
    parts.push(THEME.Saturn[facts[0].house - 1] + ".");
    parts.push(THEME.Jupiter[facts[1].house - 1] + ".");
    parts.push(THEME.Rahu[facts[2].house - 1] + ".");
    parts.push(THEME.Ketu[facts[3].house - 1] + ".");
    if (kind === "weekly" && moonHouses) {
      parts.push(`The Moon moves through your ${moonHouses.map((h) => ordinal(h)).join(", ")} house${moonHouses.length > 1 ? "s" : ""} this week, so the week's tone shifts with it.`);
    }
    if (kind === "monthly") {
      parts.push(`The Sun transits your ${ordinal(sunHouse)} house at the month's start, and the Moon completes a full circuit of your houses during the month.`);
    }
    if (kind === "yearly") {
      parts.push(`The Sun begins the year in your ${ordinal(sunHouse)} house and completes a full circuit of your houses over the year.`);
    }
    const notable = ingFacts.filter((f) => SLOW.includes(f.planet));
    for (const f of notable) {
      parts.push(`${f.planet} enters ${SIGNS[f.toSign]} — your ${ordinal(f.house)} house — on ${f.dateISO}, shifting that theme mid-${label.toLowerCase()}.`);
    }
    rows.push({
      sign: SIGNS[s],
      facts: {
        slow: facts.map((f) => ({ planet: f.planet, signName: SIGNS[f.sign], house: f.house })),
        sunHouse,
        ingresses: ingFacts,
        moonHouses,
        moonIngressCount: kind === "yearly" ? null : moonIng.length,
      },
      text: parts.join(" "),
    });
  }
  return {
    kind, label,
    startISO: isoOf(engine, jdStart, tz), endISO: isoOf(engine, jdEnd, tz),
    ingressCount: allIng.length,
    rows,
  };
}

function ordinal(n) {
  return ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th"][n - 1];
}

/* ------------------------------------------------------------------ */
/* Daily rashifal (SEO Round 2): ONE day, Moon-led.                    */
/*                                                                     */
/* The slow-graha themes are the same classical tables as the weekly/  */
/* monthly readings — they change over weeks, and the page says so.    */
/* What makes the day itself is the Moon: its sign and nakshatra at    */
/* the day's start (00:00 local), any sign change during the day with  */
/* its exact time, and any other graha's ingress that day. Every       */
/* sentence is assembled from those computed facts, in English or in   */
/* Hindi (the Hindi tables below are faithful translations of the      */
/* English ones — same themes, same framing: tendencies, not           */
/* promises).                                                          */
/* ------------------------------------------------------------------ */
const SATURN_HOUSE_HI = [
  "शनि आपकी चंद्र राशि से पहले भाव में गोचर कर रहा है — साढ़े साती का चरम चरण: शास्त्रीय पठन में यह माँग भरा, धीरे-धीरे बनने वाला समय है; गति से अधिक स्थिर परिश्रम काम आता है",
  "शनि आपके दूसरे भाव में गोचर कर रहा है — परिवार के संसाधनों और बचत में धैर्य तथा साफ़ हिसाब-किताब चाहिए",
  "शनि आपके तीसरे भाव में गोचर कर रहा है — परिश्रम और पहल को बल मिलता है; परिणाम अपने ही प्रयास से आते हैं",
  "शनि आपके चौथे भाव में गोचर कर रहा है — ढैय्या (कंटक शनि): घर और मन की शांति को सजग देखभाल और विश्राम चाहिए",
  "शनि आपके पाँचवें भाव में गोचर कर रहा है — अध्ययन, संतान और सट्टा-जोखिम धीमी गति से चलते हैं; परम्परा धैर्य की सलाह देती है",
  "शनि आपके छठे भाव में गोचर कर रहा है — शास्त्रीय दृष्टि से बलवान शनि: कार्य, दिनचर्या, तथा प्रतिद्वंद्वियों और ऋण पर विजय",
  "शनि आपके सातवें भाव में गोचर कर रहा है — साझेदारियाँ शनि की गति से चलती हैं; प्रतिबद्धताओं की दृढ़ता परखी जाती है",
  "शनि आपके आठवें भाव में गोचर कर रहा है — ढैय्या (अष्टम शनि): शास्त्रीय पठन में सावधानी का समय; कागज़ात, विश्राम और दिनचर्या व्यवस्थित रखें",
  "शनि आपके नौवें भाव में गोचर कर रहा है — बड़ों, गुरुओं और दीर्घ योजनाओं में विलंब मिलता है; धैर्य ही विषय है",
  "शनि आपके दसवें भाव में गोचर कर रहा है — कार्य-भार भारी पर दृश्यमान है; प्रतिष्ठा धीरे-धीरे बनती है",
  "शनि आपके ग्यारहवें भाव में गोचर कर रहा है — संपर्कों और स्थिर परिश्रम से लाभ शास्त्रीय दृष्टि से अनुकूल है",
  "शनि आपके बारहवें भाव में गोचर कर रहा है — साढ़े साती का आरंभ (प्रथम चरण): व्यय पर नियंत्रण और शांत, नियमित आदतें सहायक हैं",
];
const JUPITER_HOUSE_HI = [
  "गुरु आपकी चंद्र राशि से पहले भाव में गोचर कर रहा है — आत्मविश्वास, मार्गदर्शन और नई शुरुआत के लिए शास्त्रीय दृष्टि से सहायक",
  "गुरु आपके दूसरे भाव में गोचर कर रहा है — परिवार, वाणी और बचत शास्त्रीय दृष्टि से अनुकूल हैं",
  "गुरु आपके तीसरे भाव में गोचर कर रहा है — मिश्रित गुरु: प्रयास आवश्यक है; छोटी यात्राएँ और भाई-बहन प्रमुख रहते हैं",
  "गुरु आपके चौथे भाव में गोचर कर रहा है — घर और आंतरिक स्थिरता को शास्त्रीय समर्थन मिलता है",
  "गुरु आपके पाँचवें भाव में गोचर कर रहा है — गुरु के सर्वोत्तम स्थानों में एक: अध्ययन, संतान और सृजनात्मक कार्य अनुकूल",
  "गुरु आपके छठे भाव में गोचर कर रहा है — कर्मठ गुरु: स्वास्थ्य-दिनचर्या और सेवा पर ध्यान चाहिए",
  "गुरु आपके सातवें भाव में गोचर कर रहा है — साझेदारी और गठबंधन शास्त्रीय दृष्टि से अनुकूल हैं",
  "गुरु आपके आठवें भाव में गोचर कर रहा है — शांत गुरु: संयुक्त संसाधन और शोध; अपेक्षाएँ संतुलित रखें",
  "गुरु आपके नौवें भाव में गोचर कर रहा है — शास्त्रीय दृष्टि से उत्कृष्ट: गुरुजन, धर्म और दीर्घकालीन योजनाएँ अनुकूल",
  "गुरु आपके दसवें भाव में गोचर कर रहा है — कार्य और प्रतिष्ठा को शास्त्रीय समर्थन मिलता है",
  "गुरु आपके ग्यारहवें भाव में गोचर कर रहा है — लाभ, मित्रों और संपर्कों के लिए शास्त्रीय दृष्टि से बलवान",
  "गुरु आपके बारहवें भाव में गोचर कर रहा है — चिंतनशील गुरु: दान, विश्राम और पर्दे के पीछे का कार्य",
];
const RAHU_HOUSE_HI = [
  "राहु आपकी चंद्र राशि से पहले भाव में गोचर कर रहा है — महत्त्वाकांक्षा और आत्म-छवि ऊँची रहती है; बड़े कदम से पहले सलाह लें",
  "राहु आपके दूसरे भाव में गोचर कर रहा है — धन और वाणी के प्रति आकर्षण बढ़ता है; परम्परा संयमित वाणी की सलाह देती है",
  "राहु आपके तीसरे भाव में गोचर कर रहा है — शास्त्रीय दृष्टि से निर्भीक: पहल, मीडिया और भाई-बहन प्रमुख रहते हैं",
  "राहु आपके चौथे भाव में गोचर कर रहा है — घर में बेचैनी; स्थान-परिवर्तन एक विषय है",
  "राहु आपके पाँचवें भाव में गोचर कर रहा है — सट्टा और रोमांस गर्म रहते हैं; दो बार सोचें",
  "राहु आपके छठे भाव में गोचर कर रहा है — प्रतिस्पर्धा और विरोध पर विजय के लिए शास्त्रीय दृष्टि से बलवान राहु",
  "राहु आपके सातवें भाव में गोचर कर रहा है — साझेदारियों में असाधारण तीव्रता; सहयोगी सावधानी से चुनें",
  "राहु आपके आठवें भाव में गोचर कर रहा है — साझा संसाधनों में अचानक मोड़; दस्तावेज़ व्यवस्थित रखें",
  "राहु आपके नौवें भाव में गोचर कर रहा है — मान्यताओं पर प्रश्न और लंबी यात्राएँ विषय हैं",
  "राहु आपके दसवें भाव में गोचर कर रहा है — करियर की महत्त्वाकांक्षा बढ़ी हुई; दृश्यता दोनों ओर काटती है",
  "राहु आपके ग्यारहवें भाव में गोचर कर रहा है — लाभ और बड़े संपर्क-जाल के लिए शास्त्रीय दृष्टि से बलवान",
  "राहु आपके बारहवें भाव में गोचर कर रहा है — विदेशी संपर्क, व्यय और एकांत विषय हैं; नींद की रक्षा करें",
];
const KETU_HOUSE_HI = [
  "केतु आपकी चंद्र राशि से पहले भाव में गोचर कर रहा है — स्वयं के प्रति विरक्त, अंतर्मुखी स्वर",
  "केतु आपके दूसरे भाव में गोचर कर रहा है — संपत्ति के प्रति विरक्ति; वाणी कटु हो जाती है",
  "केतु आपके तीसरे भाव में गोचर कर रहा है — शांत साहस; भाई-बहन और छोटी यात्राएँ पीछे रहती हैं",
  "केतु आपके चौथे भाव में गोचर कर रहा है — घर से विरक्ति; अस्थिर आधार एक विषय है",
  "केतु आपके पाँचवें भाव में गोचर कर रहा है — सृजन और अध्ययन अंतर्मुखी होते हैं; सट्टा अनुकूल नहीं",
  "केतु आपके छठे भाव में गोचर कर रहा है — शास्त्रीय दृष्टि से साध्य: दिनचर्या, सेवा और पुराने मामले निपटाना",
  "केतु आपके सातवें भाव में गोचर कर रहा है — साझेदारियों में दूरी या असाधारण मोड़ एक विषय है",
  "केतु आपके आठवें भाव में गोचर कर रहा है — शोध, गूढ़ विषयों में रुचि और अचानक परिवर्तन प्रमुख हैं",
  "केतु आपके नौवें भाव में गोचर कर रहा है — आस्था पर प्रश्न उठते हैं और वह फिर बनती है; तीर्थ और अध्ययन प्रमुख",
  "केतु आपके दसवें भाव में गोचर कर रहा है — करियर से विरक्ति; पर्दे के पीछे का कार्य अनुकूल है",
  "केतु आपके ग्यारहवें भाव में गोचर कर रहा है — लाभ असमान लगता है; संपर्क-जाल घटता और फिर बनता है",
  "केतु आपके बारहवें भाव में गोचर कर रहा है — मोक्षोन्मुख केतु: एकांत, विश्राम और आध्यात्मिक अभ्यास अनुकूल",
];
const THEME_HI = { Saturn: SATURN_HOUSE_HI, Jupiter: JUPITER_HOUSE_HI, Rahu: RAHU_HOUSE_HI, Ketu: KETU_HOUSE_HI };

const fmtTimeAt = (jd, tz) => {
  const d = new Date((jd - 2440587.5) * 86400000 + tz * 60000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

/**
 * dailyRashifal(engine, anchor {y,m,d}, tzOffsetMinutes, lang)
 * lang: "en" | "hi". Positions are taken at 00:00 local on the anchor
 * day; ingresses are scanned over the full 24 hours and printed with
 * their local times. Returns per-sign facts + text, Moon first.
 */
export function dailyRashifal(engine, anchor, tzOffsetMinutes, lang = "en") {
  const tz = tzOffsetMinutes;
  const hi = lang === "hi";
  const jdStart = jdForLocalCivil(engine, anchor.y, anchor.m, anchor.d, 0, tz);
  const jdEnd = jdStart + 1;
  const startRows = transitRowsAt(engine, jdStart);
  const pos = {};
  for (const r of startRows) pos[r.name] = r;
  const moonIng = ingresses(engine, "Moon", jdStart, jdEnd);
  const otherIng = [];
  for (const b of BODIES) {
    if (b === "Moon") continue;
    otherIng.push(...ingresses(engine, b, jdStart, jdEnd));
  }
  otherIng.sort((a, b2) => a.jd - b2.jd);
  const moon0 = pos.Moon;
  const moonIngress = moonIng.length
    ? { toSign: moonIng[0].toSign, time: fmtTimeAt(moonIng[0].jd, tz) }
    : null;

  const rows = [];
  for (let s = 0; s < 12; s++) {
    const slow = SLOW.map((p) => ({
      planet: p, sign: pos[p].sign, signName: SIGNS[pos[p].sign], house: houseFrom(pos[p].sign, s),
    }));
    const sunHouse = houseFrom(pos.Sun.sign, s);
    const moonHouse0 = houseFrom(moon0.sign, s);
    const mi = moonIngress
      ? { toSign: moonIngress.toSign, time: moonIngress.time, house: houseFrom(moonIngress.toSign, s) }
      : null;
    const ingFacts = otherIng.map((g) => ({
      planet: g.body, toSign: g.toSign, house: houseFrom(g.toSign, s), time: fmtTimeAt(g.jd, tz),
    }));
    const themes = hi ? THEME_HI : THEME;
    const parts = [];
    if (hi) {
      parts.push(mi
        ? `चन्द्र आज का दिन ${SIGNS_HI[moon0.sign]} राशि से शुरू करता है — आपकी चंद्र राशि से ${moonHouse0}वाँ भाव, ${NAKSHATRAS_HI[moon0.nakshatra.index]} नक्षत्र — और ${mi.time} बजे ${SIGNS_HI[mi.toSign]} राशि में प्रवेश करता है, जो आपका ${mi.house}वाँ भाव है।`
        : `चन्द्र आज पूरे दिन ${SIGNS_HI[moon0.sign]} राशि में रहता है — आपकी चंद्र राशि से ${moonHouse0}वाँ भाव — ${NAKSHATRAS_HI[moon0.nakshatra.index]} नक्षत्र में (दिन के आरंभ में चरण ${moon0.nakshatra.pada})।`);
      for (const f of slow) parts.push(themes[f.planet][f.house - 1] + "।");
      for (const f of ingFacts) parts.push(`${PLANETS_HI[f.planet]} आज ${f.time} बजे ${SIGNS_HI[f.toSign]} राशि में प्रवेश करता है — आपका ${f.house}वाँ भाव।`);
    } else {
      parts.push(mi
        ? `The Moon begins today in ${SIGNS[moon0.sign]} — your ${ordinal(moonHouse0)} house, in ${moon0.nakshatra.name} nakshatra — and enters ${SIGNS[mi.toSign]}, your ${ordinal(mi.house)} house, at ${mi.time} IST.`
        : `The Moon spends today in ${SIGNS[moon0.sign]} — your ${ordinal(moonHouse0)} house — crossing ${moon0.nakshatra.name} nakshatra (pada ${moon0.nakshatra.pada} at the day's start).`);
      for (const f of slow) parts.push(themes[f.planet][f.house - 1] + ".");
      for (const f of ingFacts) parts.push(`${f.planet} enters ${SIGNS[f.toSign]} — your ${ordinal(f.house)} house — today at ${f.time} IST.`);
    }
    rows.push({
      sign: SIGNS[s],
      signHi: SIGNS_HI[s],
      facts: {
        slow,
        sunHouse,
        moon: {
          sign: moon0.sign, signName: SIGNS[moon0.sign], signNameHi: SIGNS_HI[moon0.sign],
          nakshatra: moon0.nakshatra.name, nakshatraHi: NAKSHATRAS_HI[moon0.nakshatra.index],
          pada: moon0.nakshatra.pada, house: moonHouse0, ingress: mi,
        },
        ingresses: ingFacts,
      },
      text: parts.join(" "),
    });
  }
  return {
    kind: "daily",
    dateISO: isoOf(engine, jdStart, tz),
    moon: {
      sign: moon0.sign, signName: SIGNS[moon0.sign], signNameHi: SIGNS_HI[moon0.sign],
      nakshatra: moon0.nakshatra.name, nakshatraHi: NAKSHATRAS_HI[moon0.nakshatra.index],
      pada: moon0.nakshatra.pada, ingress: moonIngress,
    },
    rows,
  };
}
