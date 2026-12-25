// KundliVed — Phase B1: Festival & Vrat calendar.
//
// Every date is computed from the site's own panchanga engine (Swiss
// Ephemeris, Lahiri): tithi at sunrise for the recurring vrats, and
// each named festival at its classical deciding moment — pradosh
// (sunset) for Diwali/Dhanteras, nishita (midnight) for Janmashtami
// and Maha Shivaratri, madhyahna (local midday) for Ganesh Chaturthi,
// Ram Navami and Nag Panchami, aparahna (afternoon) for Dussehra.
// The deciding moment is printed with every festival, because printed
// panchangas differ exactly where these conventions differ.
//
// Lunar months are AMANTA (month ends with Amavasya), the reckoning
// used across most of India for these festivals. A month is named by
// the sankranti (Sun sign-entry) that falls inside it; a month with
// no sankranti is Adhika (an intercalary month, named for the month
// that follows it). Krishna-paksha festivals are also labelled with
// their purnimanta month name (amanta month + 1), the name much of
// North India uses.
//
// Phase B Pack 2 options (both default to the historical behaviour):
//  - sunMode "limb": every sunrise/sunset/moonrise in the calendar
//    uses the printed-panchanga convention (upper limb + refraction,
//    see dailyplus.js) instead of PyJHora's disc-centre. The deciding
//    moments move with the sunrise, exactly as a printed calendar's
//    would; the conventions used are echoed in the result.
//  - monthSystem "purnimanta": month NAMES are the purnimanta ones
//    (month ends with Purnima). The mapping rule, printed wherever
//    the names are shown: a Shukla-paksha day carries the same month
//    name in both reckonings; a Krishna-paksha day carries the NEXT
//    amanta month's name in purnimanta (so amanta Ashwin Krishna is
//    purnimanta Kartik). Observance DAYS never move — the classical
//    deciding rules are amanta-based as coded; only the month labels
//    change. An Adhika month keeps its name in both reckonings.

import { SIGNS, TITHI_NAMES, norm360 } from "./kundli.js";
import { sunriseHours, sunsetHours } from "./dailyplus.js";

export const LUNAR_MONTHS = [
  "Chaitra", "Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada",
  "Ashwin", "Kartik", "Margashirsha", "Pausha", "Magha", "Phalguna",
];

const RISE_FLAGS = 32768 | 512 | 256; // HINDU_RISING | NO_REFRACTION | DISC_CENTER

function jdLocal(engine, place, y, m, d, hourFloat) {
  const utcMs = Date.UTC(y, m - 1, d) + (hourFloat * 60 - place.tzOffsetMinutes) * 60000;
  const u = new Date(utcMs);
  return engine.swe.julday(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(),
    u.getUTCHours() + u.getUTCMinutes() / 60 + u.getUTCSeconds() / 3600);
}

function elongAt(engine, jd) {
  const swe = engine.swe;
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const F = engine.FLAGS | swe.SEFLG_SIDEREAL;
  const moon = swe.calc_ut(jd, swe.SE_MOON, F)[0];
  const sun = swe.calc_ut(jd, swe.SE_SUN, F)[0];
  return { elong: norm360(moon - sun), moon: norm360(moon), sun: norm360(sun) };
}
const tithiNoAt = (engine, jd) => Math.floor(elongAt(engine, jd).elong / 12) + 1;

function moonriseHours(engine, place, y, m, d, sunMode = "disc") {
  const swe = engine.swe;
  const jdLocal = swe.julday(y, m, d, 12);
  const g = swe.revjul(jdLocal, 1);
  const jd0 = swe.julday(g.year, g.month, g.day, 0);
  const tzHours = place.tzOffsetMinutes / 60;
  // "limb" drops NO_REFRACTION + DISC_CENTER, as in dailyplus.js.
  const flags = sunMode === "limb" ? 32768 : RISE_FLAGS;
  const tret = swe.rise_trans(jd0 - tzHours / 24, swe.SE_MOON, "", engine.FLAGS,
    swe.SE_CALC_RISE | flags, [place.lon, place.lat, 0], 0, 0);
  if (!tret) return null;
  return (tret[0] - jd0) * 24 + tzHours;
}

const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const TITHI_SHORT = (n) => TITHI_NAMES[n - 1];

// Traditional accounts, in our own words — framing is explicit.
const KATHA = {
  diwali: "Traditional account: Diwali marks Rama's return to Ayodhya after fourteen years of exile, when the city is said to have lit rows of lamps to welcome him; the same night is kept for Lakshmi, goddess of prosperity, and in the Krishna tradition for the lifting of Mount Govardhan (celebrated the next day).",
  holi: "Traditional account: Holika Dahan recalls Prahlada, the young devotee of Vishnu, who survived the fire meant to destroy him while his aunt Holika perished; the colour play of the next day is linked in tradition to Krishna's playful Holi with Radha.",
  rakshaBandhan: "Traditional account: on Shravana Purnima a sister ties a rakhi (sacred thread) on her brother's wrist as a bond of protection and affection; old accounts include Draupadi tying a strip of her sari on Krishna's injured wrist.",
  janmashtami: "Traditional account: Krishna is believed to have been born at midnight in Mathura, in the prison cell of Kamsa, to Devaki and Vasudeva, on the Ashtami of the dark fortnight with the Moon in Rohini. Devotees fast through the day and break the fast after the midnight observance.",
  shivaratri: "Traditional account: Maha Shivaratri is the great night of Shiva, kept with an all-night vigil; accounts link it to Shiva's marriage to Parvati and to the night of his cosmic dance. The fast is traditionally broken the next morning.",
  ganeshChaturthi: "Traditional account: Ganesh Chaturthi celebrates the birth of Ganesha, the remover of obstacles; the clay image is welcomed at midday — the hour tradition assigns to his birth — and immersed at the festival's close (Anant Chaturdashi in the public festival).",
  dussehra: "Traditional account: Vijayadashami marks two victories — Durga's over the buffalo-demon Mahishasura, completing the nine nights, and Rama's over Ravana. Effigies of Ravana are burnt in the North; in Mysuru the day crowns the royal Dasara procession.",
  navratri: "Traditional account: the nine nights of the Devi honour the Goddess in her forms — Durga, Lakshmi and Saraswati across the three triads of nights in the common telling; the autumn (Sharad) Navratri closes with Vijayadashami.",
  karvaChauth: "Traditional account: on Karva Chauth married women traditionally fast from sunrise to moonrise for the wellbeing of their husbands, breaking the fast after sighting the Moon; the day's tales, told at the evening gathering, centre on devoted wives of legend such as Veeravati.",
  dhanteras: "Traditional account: Dhanteras opens the five days of Diwali; tradition links it to Dhanvantari, the physician of the gods, who is said to have emerged from the churning of the ocean bearing the pot of amrita, and to the worship of Lakshmi and Kubera for health and prosperity.",
  ramNavami: "Traditional account: Ram Navami celebrates the birth of Rama in Ayodhya, placed by tradition at midday on the Navami of bright Chaitra; temples read the Ramayana through the nine days that begin with Chaitra Pratipada.",
  hanumanJayanti: "Traditional account: Hanuman Jayanti celebrates the birth of Hanuman, the devoted servant of Rama; the Chaitra Purnima observance is the most widespread, though some regions keep other dates — the convention is printed with the date.",
};

// Named festivals: decided by (amanta month, tithi at the deciding moment).
// moment: "sunrise" | "sunset" | "midday" | "midnight" | "afternoon"
const NAMED = [
  { id: "diwali", name: "Diwali (Lakshmi Puja)", month: 6, tithi: 30, moment: "sunset",
    rule: "Amavasya prevailing at pradosh (sunset), in the Amavasya cycle named Kartik in purnimanta reckoning",
    note: "When Amavasya covers two consecutive evenings, regions genuinely split the date — this calendar takes the first such evening.",
    katha: KATHA.diwali },
  { id: "dhanteras", name: "Dhanteras", month: 6, tithi: 28, moment: "sunset",
    rule: "Trayodashi prevailing at pradosh (sunset), two days before Diwali in the same cycle",
    katha: KATHA.dhanteras },
  { id: "karvaChauth", name: "Karva Chauth", month: 6, tithi: 19, moment: "sunrise",
    rule: "Krishna Chaturthi at sunrise — Ashwin (amanta) / Kartik (purnimanta)",
    note: "The fast is broken at local moonrise, which differs by city.",
    katha: KATHA.karvaChauth },
  { id: "janmashtami", name: "Krishna Janmashtami", month: 4, tithi: 23, moment: "midnight",
    rule: "Ashtami prevailing at nishita (midnight) — Shravana (amanta) / Bhadrapada (purnimanta)",
    note: "Vaishnava observance additionally requires Rohini nakshatra and an Ashtami unmixed with Saptami, so Smarta and Vaishnava dates can differ by a day.",
    katha: KATHA.janmashtami },
  { id: "shivaratri", name: "Maha Shivaratri", month: 10, tithi: 29, moment: "midnight",
    rule: "Chaturdashi prevailing at nishita (midnight) — Magha (amanta) / Phalguna (purnimanta)",
    note: "Sunrise alone would often give the following day; the published convention is the midnight one, used here.",
    katha: KATHA.shivaratri },
  { id: "ganeshChaturthi", name: "Ganesh Chaturthi", month: 5, tithi: 4, moment: "midday",
    rule: "Shukla Chaturthi prevailing at madhyahna (local midday)",
    note: "Sunrise alone can give a day later; the midday convention is the published one.",
    katha: KATHA.ganeshChaturthi },
  { id: "dussehra", name: "Dussehra (Vijayadashami)", month: 6, tithi: 10, moment: "afternoon",
    rule: "Shukla Dashami prevailing at aparahna (afternoon)",
    note: "Sunrise alone can give a day later; the aparahna convention is the published one.",
    katha: KATHA.dussehra },
  { id: "ramNavami", name: "Ram Navami", month: 0, tithi: 9, moment: "midday",
    rule: "Shukla Navami prevailing at madhyahna (local midday)",
    note: "Some published calendars use the sunrise Navami and can differ by a day.",
    katha: KATHA.ramNavami },
  { id: "nagPanchami", name: "Nag Panchami", month: 4, tithi: 5, moment: "midday",
    rule: "Shukla Panchami prevailing at madhyahna (local midday)" },
  { id: "holikaDahan", name: "Holika Dahan", month: 11, tithi: 15, moment: "sunset",
    rule: "Phalguna Purnima prevailing at pradosh (sunset); the bonfire is lit that evening",
    note: "The Dahan muhurta additionally avoids Bhadra (Vishti karana). When Bhadra occupies the evening — as in 2026 — the fire is lit late at night after Bhadra ends, and many printed calendars therefore list Holika Dahan a day later (3 Mar 2026) and Holi on 4 Mar. Both conventions are shown, not hidden: this calendar dates by the pradosh-Purnima rule.",
    katha: KATHA.holi },
  { id: "rakshaBandhan", name: "Raksha Bandhan", month: 4, tithi: 15, moment: "sunrise",
    rule: "Shravana Purnima at sunrise",
    note: "The thread ceremony traditionally avoids Bhadra and prefers aparahna, which can narrow the usable window on the day.",
    katha: KATHA.rakshaBandhan },
  { id: "guruPurnima", name: "Guru Purnima", month: 3, tithi: 15, moment: "sunrise",
    rule: "Ashadha Purnima at sunrise" },
  { id: "hanumanJayanti", name: "Hanuman Jayanti", month: 0, tithi: 15, moment: "sunrise",
    rule: "Chaitra Purnima at sunrise",
    note: "Some regions observe Hanuman Jayanti on other dates (e.g. Kartik Krishna Chaturdashi in parts of the North); the Chaitra Purnima convention is the most widespread.",
    katha: KATHA.hanumanJayanti },
  { id: "navratriSharad", name: "Sharad Navratri begins", month: 6, tithi: 1, moment: "sunrise",
    rule: "Ashwin Shukla Pratipada at sunrise; the nine nights close with Vijayadashami",
    katha: KATHA.navratri },
  { id: "navratriChaitra", name: "Chaitra Navratri begins · Ugadi / Gudi Padwa", month: 0, tithi: 1, moment: "sunrise",
    rule: "Chaitra Shukla Pratipada at sunrise — the lunar new year day in the amanta reckoning" },
];

/**
 * festivalCalendar(engine, place, year, opts?)
 * place: { lat, lon, tzOffsetMinutes }. opts: { sunMode: "disc" |
 * "limb", monthSystem: "amanta" | "purnimanta" } — see the header.
 * Returns entries for the civil year at that place: { dateISO, name,
 * kind, rule, note?, katha?, tithiLabel } plus the conventions used.
 * kind: "festival" | "vrat" | "sankranti" | "info".
 */
export function festivalCalendar(engine, place, year, opts = {}) {
  const sunMode = opts.sunMode === "limb" ? "limb" : "disc";
  const monthSystem = opts.monthSystem === "purnimanta" ? "purnimanta" : "amanta";
  // Day records spanning the year with margins for month assignment.
  const days = [];
  const start = new Date(Date.UTC(year - 1, 11, 15));
  const total = 400;
  for (let i = 0; i < total; i++) {
    const dt = new Date(start.getTime() + i * 86400000);
    const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate();
    const sr = sunriseHours(engine, place, y, m, d, sunMode);
    const ss = sunsetHours(engine, place, y, m, d, sunMode);
    const rec = { y, m, d, dateISO: iso(y, m, d), sunrise: sr, sunset: ss, polar: sr === null || ss === null };
    if (!rec.polar) {
      const jdSr = jdLocal(engine, place, y, m, d, sr);
      const at = elongAt(engine, jdSr);
      rec.tithiSr = Math.floor(at.elong / 12) + 1;
      rec.sunSignSr = Math.floor(at.sun / 30);
    }
    days.push(rec);
  }
  // Amavasya days split the year into amanta months.
  const amaIdx = [];
  days.forEach((r, i) => { if (r.tithiSr === 30) amaIdx.push(i); });
  const monthOf = new Array(days.length).fill(null);
  for (let s = 0; s + 1 < amaIdx.length; s++) {
    const from = amaIdx[s] + 1, to = amaIdx[s + 1]; // (prev Ama, this Ama]
    let entered = null;
    for (let i = from; i <= to; i++) {
      if (i > 0 && days[i].sunSignSr !== undefined && days[i - 1].sunSignSr !== undefined && days[i].sunSignSr !== days[i - 1].sunSignSr) entered = days[i].sunSignSr;
    }
    for (let i = from; i <= to; i++) monthOf[i] = { monthIdx: entered, adhika: entered === null, spanStart: from };
  }
  // Adhika spans take the name of the following month.
  for (let s = 0; s + 1 < amaIdx.length; s++) {
    const from = amaIdx[s] + 1, to = amaIdx[s + 1];
    if (monthOf[from] && monthOf[from].adhika) {
      let next = null;
      for (let j = to + 1; j < days.length; j++) { if (monthOf[j] && !monthOf[j].adhika) { next = monthOf[j].monthIdx; break; } }
      for (let i = from; i <= to; i++) monthOf[i] = { monthIdx: next, adhika: true, spanStart: from };
    }
  }
  // Span table + the purnimanta tag of every day (Phase B Pack 2).
  // Purnimanta month M = Krishna paksha of amanta M−1 + Shukla paksha
  // of amanta M, so: Shukla day → its own span's tag; Krishna day →
  // the FOLLOWING span's tag (an adhika span's Krishna days belong to
  // the nija month that follows it, a nija span's Krishna days to the
  // next month — adhika when the next span is adhika).
  const spans = [];
  for (let s = 0; s + 1 < amaIdx.length; s++) {
    const first = monthOf[amaIdx[s] + 1];
    spans.push(first ? { monthIdx: first.monthIdx, adhika: first.adhika } : { monthIdx: null, adhika: false });
  }
  const spanOf = new Array(days.length).fill(-1);
  for (let s = 0; s + 1 < amaIdx.length; s++) for (let i = amaIdx[s] + 1; i <= amaIdx[s + 1]; i++) spanOf[i] = s;
  const purOf = new Array(days.length).fill(null);
  for (let i = 0; i < days.length; i++) {
    const s = spanOf[i];
    if (s < 0 || days[i].tithiSr === undefined) continue;
    purOf[i] = days[i].tithiSr <= 15 ? spans[s] : (spans[s + 1] || spans[s]);
  }
  // First day carrying each adhika purnimanta tag (the purnimanta
  // Adhika month opens the day after the previous month's Purnima).
  const firstPurAdhika = new Map();
  if (monthSystem === "purnimanta") {
    for (let i = 0; i < days.length; i++) {
      const p = purOf[i];
      if (p && p.adhika && p.monthIdx !== null && p.monthIdx !== undefined && !firstPurAdhika.has(p.monthIdx)) firstPurAdhika.set(p.monthIdx, i);
    }
  }
  const tithiAtMoment = (rec, moment) => {
    if (rec.polar) return null;
    let hour;
    if (moment === "sunrise") hour = rec.sunrise;
    else if (moment === "sunset") hour = rec.sunset;
    else if (moment === "midday") hour = (rec.sunrise + rec.sunset) / 2;
    else if (moment === "afternoon") hour = rec.sunrise + (rec.sunset - rec.sunrise) * 0.6;
    else if (moment === "midnight") hour = 24; // nishita: the midnight ending this civil day
    else hour = rec.sunrise;
    return tithiNoAt(engine, jdLocal(engine, place, rec.y, rec.m, rec.d, hour));
  };

  const entries = [];
  const firedNamed = new Set();
  const inYear = (r) => r.y === year;
  days.forEach((rec, i) => {
    if (!inYear(rec) || rec.polar) return;
    const mo = monthOf[i];
    const monthName = mo && mo.monthIdx !== null && mo.monthIdx !== undefined ? LUNAR_MONTHS[mo.monthIdx] : null;
    const monthTag = mo && mo.adhika ? `Adhika ${monthName}` : monthName;
    // The tag the chosen reckoning prints (Pack 2): amanta = mo;
    // purnimanta = purOf[i]. Festival MATCHING below always uses the
    // amanta mo — only display names follow the reckoning.
    const act = monthSystem === "purnimanta" ? (purOf[i] || mo) : mo;
    const actName = act && act.monthIdx !== null && act.monthIdx !== undefined ? LUNAR_MONTHS[act.monthIdx] : null;
    const actTag = (act && act.adhika ? `Adhika ${actName}` : actName) || monthTag;
    // Sankranti (Sun sign change at sunrise)
    if (i > 0 && days[i - 1].sunSignSr !== undefined && rec.sunSignSr !== days[i - 1].sunSignSr) {
      entries.push({ dateISO: rec.dateISO, kind: "sankranti", name: `${SIGNS[rec.sunSignSr]} Sankranti`,
        rule: `The Sun enters sidereal ${SIGNS[rec.sunSignSr]} (Lahiri) on this date at this place`,
        tithiLabel: rec.tithiSr ? TITHI_SHORT(rec.tithiSr) : "" });
    }
    if (mo && monthName) {
      const t = rec.tithiSr;
      const paksha = t <= 15 ? "Shukla" : "Krishna";
      // Ekadashi: the classical Smarta rule looks at arunodaya (the
      // pre-dawn watch, ~96 min before sunrise) as well as sunrise —
      // an Ekadashi that begins and ends between two sunrises (kshaya
      // at sunrise) is still observed, on the day it begins.
      const jdAru = jdLocal(engine, place, rec.y, rec.m, rec.d, rec.sunrise - 1.6);
      const tAru = Math.floor(elongAt(engine, jdAru).elong / 12) + 1;
      const ekTithi = (t === 11 || t === 26) ? t : ((tAru === 11 || tAru === 26) ? tAru : null);
      if (ekTithi !== null) entries.push({ dateISO: rec.dateISO, kind: "vrat", name: `${actTag} ${ekTithi <= 15 ? "Shukla" : "Krishna"} Ekadashi`,
        rule: `Ekadashi tithi (${TITHI_SHORT(ekTithi)}) prevailing at arunodaya (pre-dawn) or sunrise`,
        note: "Vaishnava observance follows additional rules (Dashami-viddha) and can differ by a day in some years. When the tithi spans two sunrises, traditions differ on the observance day. Parana (breaking the fast) is traditionally on the following Dwadashi morning, after sunrise and before the Dwadashi tithi ends.",
        tithiLabel: TITHI_SHORT(ekTithi) });
      if (t === 15) entries.push({ dateISO: rec.dateISO, kind: "vrat", name: `${actTag} Purnima`,
        rule: "Purnima (full moon) tithi prevailing at sunrise", tithiLabel: TITHI_SHORT(t) });
      if (t === 30) {
        const nextMo = monthOf[i + 1];
        const label = nextMo && nextMo.monthIdx !== null && nextMo.monthIdx !== undefined ? LUNAR_MONTHS[nextMo.monthIdx] : monthTag;
        if (monthSystem === "purnimanta") {
          entries.push({ dateISO: rec.dateISO, kind: "vrat", name: `${actTag} Amavasya`,
            rule: `Amavasya tithi prevailing at sunrise — the closing day of purnimanta ${actTag} (the same day is the last day of amanta ${monthTag})`,
            tithiLabel: TITHI_SHORT(t) });
        } else {
          entries.push({ dateISO: rec.dateISO, kind: "vrat", name: `${label} Amavasya`,
            rule: `Amavasya tithi prevailing at sunrise — the last day of amanta ${monthTag}; the Amavasya itself is named for the month that begins after it (${label})`,
            tithiLabel: TITHI_SHORT(t) });
        }
      }
      // Pradosh: Trayodashi at sunset
      const tSet = tithiAtMoment(rec, "sunset");
      if (tSet === 13 || tSet === 28) entries.push({ dateISO: rec.dateISO, kind: "vrat", name: `Pradosh Vrat (${tSet === 13 ? "Shukla" : "Krishna"})`,
        rule: "Trayodashi tithi prevailing at pradosh (sunset)", tithiLabel: TITHI_SHORT(tSet) });
      // Sankashti: Krishna Chaturthi at moonrise
      const mr = moonriseHours(engine, place, rec.y, rec.m, rec.d, sunMode);
      if (mr !== null) {
        const tMr = tithiNoAt(engine, jdLocal(engine, place, rec.y, rec.m, rec.d, mr));
        if (tMr === 19) entries.push({ dateISO: rec.dateISO, kind: "vrat", name: "Sankashti Chaturthi",
          rule: "Krishna Chaturthi tithi prevailing at moonrise (the fast is broken after moonrise)",
          tithiLabel: TITHI_SHORT(tMr) });
      }
      // Named festivals at their deciding moments — first match only:
      // when a long tithi prevails at the deciding moment on two
      // consecutive days, the observance is the first such day.
      for (const f of NAMED) {
        if (firedNamed.has(f.id)) continue;
        if (f.month !== mo.monthIdx || mo.adhika) continue;
        const tm = tithiAtMoment(rec, f.moment);
        if (tm === f.tithi) {
          firedNamed.add(f.id);
          entries.push({ dateISO: rec.dateISO, kind: "festival", name: f.name, rule: f.rule,
            note: f.note || null, katha: f.katha || null, tithiLabel: TITHI_SHORT(tm) });
        }
      }
    }
    if (monthSystem === "amanta" && mo && mo.adhika && rec.d === days[mo.spanStart].d && rec.dateISO === days[mo.spanStart].dateISO) {
      entries.push({ dateISO: rec.dateISO, kind: "info", name: `Adhika Maas (${monthName}) begins`,
        rule: "This lunar month contains no sankranti (no Sun sign-entry), so it is intercalary — Adhika — and takes the name of the month that follows it",
        tithiLabel: "" });
    }
    if (monthSystem === "purnimanta" && act && act.adhika && firstPurAdhika.get(act.monthIdx) === i) {
      entries.push({ dateISO: rec.dateISO, kind: "info", name: `Adhika Maas (${actName}) begins`,
        rule: "In purnimanta reckoning the intercalary month opens the day after the Purnima that closed the previous month: the bright half ahead contains no sankranti (no Sun sign-entry), so the month is Adhika and takes the name of the month that follows it",
        tithiLabel: "" });
    }
  });
  // Holi (Dhulandi) = day after Holika Dahan
  const dahan = entries.filter((e) => e.name === "Holika Dahan");
  for (const dh of dahan) {
    const dt = new Date(Date.UTC(...dh.dateISO.split("-").map((x, ix) => ix === 1 ? Number(x) - 1 : Number(x))) + 86400000);
    entries.push({ dateISO: iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()), kind: "festival",
      name: "Holi (Dhulandi)", rule: "The day after Holika Dahan — Phalguna Purnima's following morning in most regions",
      note: "Some regions play colours on the Purnima day itself; the two-day split is printed, not hidden.",
      katha: KATHA.holi, tithiLabel: "" });
  }
  entries.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  return { year, entries, conventions: { sunMode, monthSystem } };
}
