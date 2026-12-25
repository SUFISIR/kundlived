// KundliVed — Phase 5c Gochar + Phase 6.4 Daily Panchanga + 6.6 Sade Sati
// + 6.7 Daily Rashifal. All computed live in-browser from the same Swiss
// Ephemeris engine (Lahiri, mean node). Nothing leaves the device.
// Sunrise/sunset mirror PyJHora drik (Hindu rising flags), same pattern as
// advanced.js sunEvent. Rashifal texts are plain classical themes only:
// no guarantees, no death/health/legal predictions.

import { validateChartInput, SIGNS, NAKSHATRAS, TITHI_NAMES, YOGA_NAMES, VARA_NAMES, norm360, nakshatraOf, karanaOf } from "./kundli.js";

const RISE_FLAGS = 32768 | 512 | 256; // HINDU_RISING | NO_REFRACTION | DISC_CENTER
// Phase B Pack 2 "printed panchanga" variant (see dailyplus.js):
// dropping NO_REFRACTION + DISC_CENTER leaves the upper-limb,
// refraction-applied rise — measured 3.5–7.3 min earlier at sunrise
// on this engine. Display convention for the Daily view only.
const RISE_FLAGS_PRINTED = 32768;
const riseFlags = (mode) => (mode === "limb" ? RISE_FLAGS_PRINTED : RISE_FLAGS);
const PLANETS = [
  ["Sun", "SE_SUN"], ["Moon", "SE_MOON"], ["Mars", "SE_MARS"], ["Mercury", "SE_MERCURY"],
  ["Jupiter", "SE_JUPITER"], ["Venus", "SE_VENUS"], ["Saturn", "SE_SATURN"], ["Rahu", "SE_MEAN_NODE"],
];

function jdForLocal(engine, y, m, d, hh, mm, tzOffsetMinutes) {
  const utcMs = Date.UTC(y, m - 1, d, hh, mm) - tzOffsetMinutes * 60000;
  const u = new Date(utcMs);
  return engine.swe.julday(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(),
    u.getUTCHours() + u.getUTCMinutes() / 60 + u.getUTCSeconds() / 3600);
}

function positionsAt(engine, jdUt) {
  const swe = engine.swe;
  swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
  const SID = engine.FLAGS | swe.SEFLG_SIDEREAL;
  const out = {};
  for (const [name, body] of PLANETS) {
    const r = swe.calc_ut(jdUt, swe[body], SID);
    out[name] = { abs: norm360(r[0]), speed: r[3] };
  }
  out.Ketu = { abs: norm360(out.Rahu.abs + 180), speed: out.Rahu.speed };
  return out;
}

function sunEventHours(engine, y, m, d, tzOffsetMinutes, lat, lon, rsmi) {
  const swe = engine.swe;
  const jdLocal = swe.julday(y, m, d, 12); // any time that day; revjul gives the date
  const g = swe.revjul(jdLocal, 1);
  const jd0 = swe.julday(g.year, g.month, g.day, 0);
  const tzHours = tzOffsetMinutes / 60;
  const tret = swe.rise_trans(jd0 - tzHours / 24, swe.SE_SUN, "", engine.FLAGS, rsmi, [lon, lat, 0], 0, 0);
  if (!tret) return null;
  return (tret[0] - jd0) * 24 + tzHours;
}

export function fmtHours(h) {
  if (h === null || h === undefined || Number.isNaN(h)) return "—";
  h = ((h % 24) + 24) % 24;
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
}

// --- Phase 5c: Gochar (today's transits) ---
export function gocharToday(engine, tzOffsetMinutes) {
  const now = new Date(Date.now() + tzOffsetMinutes * 60000);
  const jdUt = jdForLocal(engine, now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate(), 12, 0, tzOffsetMinutes);
  const pos = positionsAt(engine, jdUt);
  const rows = Object.entries(pos).map(([name, p]) => ({
    name, abs: p.abs, sign: Math.floor(p.abs / 30), signName: SIGNS[Math.floor(p.abs / 30)],
    degree: p.abs % 30, nakshatra: nakshatraOf(p.abs), retrograde: p.speed < 0 && name !== "Rahu" && name !== "Ketu",
  }));
  return { dateISO: now.toISOString().slice(0, 10), rows, moonSign: Math.floor(pos.Moon.abs / 30) };
}

// One-line highlight per transit Moon sign (classical theme, plain words).
export const MOON_TRANSIT_THEMES_HI = [
  "मेष में चंद्र: दिन का स्वर सीधा और ऊर्जावान।",
  "वृषभ में चंद्र: दिन का स्वर स्थिर, सुख और धन की ओर।",
  "मिथुन में चंद्र: दिन का स्वर बातूनी और जिज्ञासु।",
  "कर्क में चंद्र: दिन का स्वर घर-परिवार की ओर।",
  "सिंह में चंद्र: दिन का स्वर गर्वीला और अभिव्यंजक।",
  "कन्या में चंद्र: दिन का स्वर सावधान और बारीकी-पसंद।",
  "तुला में चंद्र: दिन का स्वर संतुलित और लोगों की ओर।",
  "वृश्चिक में चंद्र: दिन का स्वर गहन और निजी।",
  "धनु में चंद्र: दिन का स्वर खुला और सीखने की ओर।",
  "मकर में चंद्र: दिन का स्वर काम और कर्तव्य की ओर।",
  "कुम्भ में चंद्र: दिन का स्वर समूह और विचारों की ओर।",
  "मीन में चंद्र: दिन का स्वर सौम्य और चिंतनशील।",
];
export const MOON_TRANSIT_THEMES_MR = [
  "चंद्र मेषेत: दिवसाला थेट, ऊर्जावान सूर.",
  "चंद्र वृषभेत: दिवसाला स्थिर, सुख-सोयी आणि पैशाकडे झुकणारा सूर.",
  "चंद्र मिथुनेत: दिवसाला बोलका, जिज्ञासू सूर.",
  "चंद्र कर्केत: दिवसाला घर-कुटुंबाचा सूर.",
  "चंद्र सिंहेत: दिवसाला अभिमानी, अभिव्यक्त सूर.",
  "चंद्र कन्येत: दिवसाला काळजीपूर्वक, तपशीलाकडे लक्ष देणारा सूर.",
  "चंद्र तुळेत: दिवसाला संतुलित, लोकांकडे झुकणारा सूर.",
  "चंद्र वृश्चिकेत: दिवसाला तीव्र, खाजगी सूर.",
  "चंद्र धनुत: दिवसाला मोकळा, शिकण्याकडे झुकणारा सूर.",
  "चंद्र मकरेत: दिवसाला काम-कर्तव्याचा सूर.",
  "चंद्र कुंभात: दिवसाला गट-विचारांचा सूर.",
  "चंद्र मीनेत: दिवसाला सौम्य, आत्मपरीक्षणाचा सूर.",
];

export const MOON_TRANSIT_THEMES_TA = [
  "சந்திரன் மேஷத்தில்: நாளுக்கு நேரடியான, சுறுசுறுப்பான தொனி.",
  "சந்திரன் ரிஷபத்தில்: நாளுக்கு நிலையான, வசதி-பணம் சார்ந்த தொனி.",
  "சந்திரன் மிதுனத்தில்: நாளுக்கு பேச்சுவார்த்தை, ஆர்வம் நிறைந்த தொனி.",
  "சந்திரன் கடகத்தில்: நாளுக்கு வீடு-குடும்பத் தொனி.",
  "சந்திரன் சிம்மத்தில்: நாளுக்கு பெருமை, வெளிப்பாடு நிறைந்த தொனி.",
  "சந்திரன் கன்னியில்: நாளுக்கு கவனமான, நுணுக்கம் சார்ந்த தொனி.",
  "சந்திரன் துலாத்தில்: நாளுக்கு சமநிலையான, மக்கள் சார்ந்த தொனி.",
  "சந்திரன் விருச்சிகத்தில்: நாளுக்கு தீவிரமான, தனிப்பட்ட தொனி.",
  "சந்திரன் தனுசில்: நாளுக்கு திறந்த, கற்றல் சார்ந்த தொனி.",
  "சந்திரன் மகரத்தில்: நாளுக்கு வேலை-கடமைத் தொனி.",
  "சந்திரன் கும்பத்தில்: நாளுக்கு குழு-கருத்துகள் சார்ந்த தொனி.",
  "சந்திரன் மீனத்தில்: நாளுக்கு மென்மையான, சிந்தனைத் தொனி.",
];

export const MOON_TRANSIT_THEMES = [
  "Moon in Aries: a direct, energetic tone to the day.",
  "Moon in Taurus: a steady, comfort-and-money tone to the day.",
  "Moon in Gemini: a talkative, curious tone to the day.",
  "Moon in Cancer: a home-and-family tone to the day.",
  "Moon in Leo: a proud, expressive tone to the day.",
  "Moon in Virgo: a careful, detail-focused tone to the day.",
  "Moon in Libra: a balanced, people-focused tone to the day.",
  "Moon in Scorpio: an intense, private tone to the day.",
  "Moon in Sagittarius: an open, learning-focused tone to the day.",
  "Moon in Capricorn: a work-and-duty tone to the day.",
  "Moon in Aquarius: a group-and-ideas tone to the day.",
  "Moon in Pisces: a gentle, reflective tone to the day.",
];

export const MOON_TRANSIT_THEMES_BY_LANG = { hi: MOON_TRANSIT_THEMES_HI, mr: MOON_TRANSIT_THEMES_MR, ta: MOON_TRANSIT_THEMES_TA };

// --- Phase 6.4: Daily Panchanga for a chosen place/date ---
// sunMode (Phase B Pack 2): "disc" = PyJHora disc-centre (default,
// unchanged); "limb" = printed-panchanga upper limb + refraction.
export function dailyPanchanga(engine, place, y, m, d, sunMode = "disc") {
  const swe = engine.swe;
  const { lat, lon, tzOffsetMinutes } = place;
  validateChartInput({year:y,month:m,day:d,hour:12,minute:0,tzOffsetMinutes,lat,lon},{daily:true});
  const sunrise = sunEventHours(engine, y, m, d, tzOffsetMinutes, lat, lon, swe.SE_CALC_RISE | riseFlags(sunMode));
  const sunset = sunEventHours(engine, y, m, d, tzOffsetMinutes, lat, lon, swe.SE_CALC_SET | riseFlags(sunMode));
  // Panchanga is taken at sunrise (the classical convention). At polar
  // latitudes there may be no sunrise that day (SE3 also has no Moshier
  // fallback to paper over a NaN Julian day): fall back to local noon
  // for the positions and print sunrise/sunset as "—" via fmtHours.
  const srBase = sunrise === null || sunset === null ? 12 : sunrise;
  const srH = Math.floor(srBase), srM = Math.round((srBase - srH) * 60);
  const jdSr = jdForLocal(engine, y, m, d, srH, srM, tzOffsetMinutes);
  const pos = positionsAt(engine, jdSr);
  const elong = norm360(pos.Moon.abs - pos.Sun.abs);
  const tithiIdx = Math.floor(elong / 12);
  const yogaIdx = Math.floor(norm360(pos.Sun.abs + pos.Moon.abs) / (360 / 27));
  const karana = karanaOf(elong);
  // Rahu Kaal: weekday segment (1/8th of daytime), classical order Mon..Sun
  const vara = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun
  const RAHU_SEG = { 1: 2, 2: 7, 3: 5, 4: 6, 5: 4, 6: 3, 0: 8 }; // Mon=2nd segment ... Sun=8th
  const seg = RAHU_SEG[vara];
  // Finding 4: polar day/night or sunset past midnight => Rahu Kaal
  // undefined/reversed; never print 00:00-00:00 or a reversed span.
  const rkValid = sunrise!==null && sunset!==null && Number.isFinite(sunrise) && Number.isFinite(sunset) && sunset>sunrise && (sunset-sunrise)<24;
  const dayLen = rkValid ? sunset - sunrise : null;
  const rkStart = rkValid ? sunrise + (seg - 1) * (dayLen / 8) : null;
  const rkEnd = rkValid ? sunrise + seg * (dayLen / 8) : null;
  return {
    dateISO: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    vara: VARA_NAMES[vara], // VARA_NAMES is indexed by getUTCDay() (0 = Sunday), as in kundli.js
    sunrise: fmtHours(sunrise), sunset: fmtHours(sunset),
    tithi: TITHI_NAMES[tithiIdx], tithiNo: tithiIdx + 1,
    nakshatra: nakshatraOf(pos.Moon.abs),
    yoga: YOGA_NAMES[yogaIdx],
    karana: karana.name || karana,
    moonSign: SIGNS[Math.floor(pos.Moon.abs / 30)],
    rahuKaal: rkValid ? fmtHours(rkStart) + " – " + fmtHours(rkEnd) : "— (undefined: no normal sunrise–sunset day at this place/date)",
    rahuKaalValid: rkValid, rahuKaalStart: rkStart, rahuKaalEnd: rkEnd, sunriseHours: sunrise, sunsetHours: sunset,
  };
}

// Transit rows at an arbitrary instant (Phase B rashifal periods reuse
// the exact gochar computation — one source of truth).
export function transitRowsAt(engine, jdUt) {
  const pos = positionsAt(engine, jdUt);
  return Object.entries(pos).map(([name, p]) => ({
    name, abs: p.abs, sign: Math.floor(p.abs / 30), signName: SIGNS[Math.floor(p.abs / 30)],
    degree: p.abs % 30, nakshatra: nakshatraOf(p.abs), retrograde: p.speed < 0 && name !== "Rahu" && name !== "Ketu",
  }));
}

// Local civil date/time -> UT Julian Day (same convention as jdForLocal).
export function jdForLocalCivil(engine, y, m, d, hourFloat, tzOffsetMinutes) {
  const utcMs = Date.UTC(y, m - 1, d) + (hourFloat * 60 - tzOffsetMinutes) * 60000;
  const u = new Date(utcMs);
  return engine.swe.julday(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(),
    u.getUTCHours() + u.getUTCMinutes() / 60 + u.getUTCSeconds() / 3600);
}

// --- Phase 6.6: Sade Sati / Dhaiya from Saturn transits ---
// Scans Saturn's sidereal sign daily (coarse step 5 days, refined to the
// day) from 3 years ago to 12 years ahead. Phase is defined relative to the
// natal Moon sign: Saturn in sign-1 = rising phase, same sign = peak,
// sign+1 = setting; Saturn 4th or 8th from Moon sign = Dhaiya (Kantaka /
// Ashtama Shani in the common naming used here).
export function sadeSati(engine, moonSign, now = new Date()) {
  const swe = engine.swe;
  const satSignAt = (jd) => {
    swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
    const r = swe.calc_ut(jd, swe.SE_SATURN, engine.FLAGS | swe.SEFLG_SIDEREAL);
    return Math.floor(norm360(r[0]) / 30);
  };
  const rel = (satSign) => (((satSign - moonSign) % 12) + 12) % 12; // 0 same, 11 = one before, 1 = one after
  const phaseOf = (r) => r === 11 ? "Sade Sati — first phase (Saturn in the sign before your Moon sign)"
    : r === 0 ? "Sade Sati — second (peak) phase (Saturn over your Moon sign)"
    : r === 1 ? "Sade Sati — third phase (Saturn in the sign after your Moon sign)"
    : r === 3 ? "Dhaiya — Saturn 4th from your Moon sign (Kantaka Shani)"
    : r === 7 ? "Dhaiya — Saturn 8th from your Moon sign (Ashtama Shani)"
    : null;
  const jdNow = swe.julday(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate(), 12);
  const startJd = jdNow - 3 * 365.25, endJd = jdNow + 12 * 365.25;
  const periods = [];
  let cur = null;
  for (let jd = startJd; jd <= endJd; jd += 5) {
    const ph = phaseOf(rel(satSignAt(jd)));
    if (ph && !cur) cur = { phase: ph, fromJd: jd };
    if ((!ph || (cur && ph !== cur.phase)) && cur) { cur.toJd = jd; periods.push(cur); cur = ph ? { phase: ph, fromJd: jd } : null; }
  }
  if (cur) { cur.toJd = endJd; periods.push(cur); }
  const fmt = (jd) => { const g = swe.revjul(jd, 1); return `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`; };
  const out = periods.map((p) => ({ phase: p.phase, from: fmt(p.fromJd), to: fmt(p.toJd), active: jdNow >= p.fromJd && jdNow < p.toJd }));
  return { periods: out, current: out.find((p) => p.active) || null };
}

// --- Phase 6.7: Daily rashifal for all 12 Moon signs ---
// Basis: today's transit Moon sign counted from each natal Moon sign, plus
// slow transits (Saturn, Jupiter) noted when they touch the sign. Themes are
// classical and general; no guarantees and no death/health/legal content.
const HOUSE_THEMES = [
  "the Moon moves through your own sign — feelings run close to the surface; a day to start things calmly",
  "the Moon is 2nd from your sign — family, food and money matters get attention",
  "the Moon is 3rd from your sign — effort, siblings and short trips are favoured themes",
  "the Moon is 4th from your sign — home, mother and rest come forward",
  "the Moon is 5th from your sign — children, study and creative work come forward",
  "the Moon is 6th from your sign — work, routine and clearing small debts of time",
  "the Moon is 7th from your sign — partners and other people set the day's tone",
  "the Moon is 8th from your sign — a day for care, patience and keeping papers in order",
  "the Moon is 9th from your sign — teachers, elders and long-term plans come forward",
  "the Moon is 10th from your sign — work and public duties take the lead",
  "the Moon is 11th from your sign — gains, friends and networks are the theme",
  "the Moon is 12th from your sign — rest, spending control and quiet time help",
];
export function dailyRashifal(engine, tzOffsetMinutes) {
  const g = gocharToday(engine, tzOffsetMinutes);
  const sat = g.rows.find((r) => r.name === "Saturn");
  const jup = g.rows.find((r) => r.name === "Jupiter");
  const out = [];
  for (let s = 0; s < 12; s++) {
    const house = (((g.moonSign - s) % 12) + 12) % 12;
    let text = `For ${SIGNS[s]} Moon sign: ${HOUSE_THEMES[house]}.`;
    if (sat.sign === s) text += " Saturn is transiting your Moon sign itself (part of Sade Sati for this sign).";
    if (jup.sign === s) text += " Jupiter transits your Moon sign, classically read as a supportive influence.";
    out.push({ sign: SIGNS[s], text });
  }
  return { dateISO: g.dateISO, moonSignName: SIGNS[g.moonSign], rows: out };
}
