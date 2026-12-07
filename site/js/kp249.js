// KundliVed — KP 249 sub-lord table (owner's buildKP249Table spec, item 10).
// Deterministic generation: the 27 nakshatras are each divided into 9 subs in
// Vimshottari proportion (lord's dasha years / 120 of the nakshatra span),
// subs run in Vimshottari cycle order starting from the nakshatra's own lord,
// and every sub is SPLIT at a 30° sign boundary when the boundary falls
// strictly inside it. All arithmetic is in INTEGER arc-seconds
// (nakshatra = 48000", sub width = years * 400"), so the table is exact:
// 243 unsplit subs + 6 genuine splits = 249 rows. (Three Mars-lord
// nakshatras — Mrigashira, Chitra, Dhanishta — have a sub edge landing
// EXACTLY on a sign boundary, so they contribute no split.)
// Cross-checked in tests/verify-kp249.mjs against the site's existing KP
// module (kp.js starSub) for the golden chart's 12 Placidus cusps + 9
// grahas: full agreement required, and against PyJHora's prasna_kp_249_dict
// heritage (the same table the existing KP module was verified against).

export const VIM_ORDER_249 = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
// sign lords by sign index 0..11 (Aries..Pisces) — classical rulerships
export const SIGN_LORDS_249 = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];

const NAK_AS = 48000;          // 13°20' in arc-seconds
const SIGN_AS = 30 * 3600;     // 108000

export function buildKP249Table() {
  const rows = [];
  for (let n = 0; n < 27; n++) {
    const starLord = VIM_ORDER_249[n % 9];
    const startIdx = VIM_ORDER_249.indexOf(starLord);
    let cursor = n * NAK_AS;
    for (let i = 0; i < 9; i++) {
      const subLord = VIM_ORDER_249[(startIdx + i) % 9];
      const width = VIM_YEARS[subLord] * 400;
      let segStart = cursor;
      const segEnd = cursor + width;
      // split at any sign boundary strictly inside (segStart, segEnd)
      let boundary = (Math.floor(segStart / SIGN_AS) + 1) * SIGN_AS;
      while (boundary < segEnd) {
        rows.push(makeRow(rows.length, segStart, boundary, n, starLord, subLord));
        segStart = boundary;
        boundary += SIGN_AS;
      }
      rows.push(makeRow(rows.length, segStart, segEnd, n, starLord, subLord));
      cursor = segEnd;
    }
  }
  return rows;
}

function makeRow(idx, startAs, endAs, nakIndex, starLord, subLord) {
  const sign = Math.floor(startAs / SIGN_AS) % 12;
  return {
    index: idx + 1,
    startDeg: startAs / 3600,
    endDeg: endAs / 3600,
    sign,
    signLord: SIGN_LORDS_249[sign],
    nakshatraIndex: nakIndex,
    starLord,
    subLord,
  };
}

let _table = null;
export function kp249Table() {
  if (!_table) _table = buildKP249Table();
  return _table;
}

// Sub-lord row for an absolute sidereal longitude (KP ayanamsa longitudes,
// as produced by kp.js computeKP).
export function kp249Lookup(abs) {
  const lon = ((abs % 360) + 360) % 360;
  const t = kp249Table();
  // binary search on startDeg
  let lo = 0, hi = t.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (t[mid].startDeg <= lon) lo = mid; else hi = mid - 1;
  }
  return t[lo];
}
