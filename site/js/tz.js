/**
 * tz.js — historical UTC offsets from IANA timezone names.
 *
 * The offset for a *local wall-clock time* in an IANA zone is derived
 * from the runtime's tz database (Intl / ICU) by fixed-point iteration:
 * guess a UTC instant, read the zone's wall time there, and correct the
 * guess until the wall time matches the requested local time. This
 * handles historical rules — India's wartime +6:30 (May 1942 – Oct
 * 1945), DST transitions, and zones that changed their base offset —
 * instead of assuming today's standard offset for every birth date.
 *
 * Ambiguous wall times (the repeated hour at a fall-back transition)
 * resolve to one of the two real offsets; that ambiguity is inherent
 * to the civil time itself, not to this function.
 */
/**
 * The single source for the timezone-database wording printed on the
 * Chart Receipt (Copy Data and the print footer take it from the same
 * receipt lines). Offsets come from the IANA tz database as shipped
 * in the visitor's own browser (Intl/ICU), so the version in force is
 * the browser's; the auto-updater watches upstream tzdb releases,
 * and this label is the one place the receipt's wording lives.
 */
export const TZDB_SOURCE_LABEL = "IANA tzdb via your browser's Intl/ICU";

const dtfCache = new Map();
function formatter(iana) {
  let f = dtfCache.get(iana);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: iana, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    });
    dtfCache.set(iana, f);
  }
  return f;
}

/** Offset (minutes east of UTC) in effect at a UTC instant. */
export function tzOffsetAtInstant(iana, utcMs) {
  const parts = Object.fromEntries(
    formatter(iana).formatToParts(new Date(utcMs)).map((x) => [x.type, x.value])
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, (+parts.hour) % 24, +parts.minute, +parts.second);
  return Math.round((asUtc - utcMs) / 60000); // minute-rounded; sub-minute historical offsets noted on receipt (finding 10)
}

/**
 * Offset (minutes east of UTC) for a local wall-clock time
 * (year, month 1-12, day, hour, minute) in an IANA zone.
 * Returns null if the zone name is unknown to the runtime.
 */
export function tzOffsetMinutesFor(iana, y, mo, d, hh, mm) {
  try {
    const localAsUtc = Date.UTC(y, mo - 1, d, hh, mm);
    let guess = localAsUtc;
    for (let i = 0; i < 3; i++) {
      const off = tzOffsetAtInstant(iana, guess);
      const next = localAsUtc - off * 60000;
      if (next === guess) return off;
      guess = next;
    }
    return tzOffsetAtInstant(iana, guess);
  } catch {
    return null;
  }
}

/** Classify a local wall time: "normal" | "nonexistent" (DST gap /
 * skipped day) | "ambiguous" (fall-back repeated hour), with the
 * offset(s) involved. Detection: candidate offsets sampled ±2 days;
 * a candidate is real iff mapping local->UTC with it round-trips. */
export function classifyLocalTime(iana, y, mo, d, hh, mm) {
  try {
    const localAsUtc = Date.UTC(y, mo - 1, d, hh, mm);
    const cands = new Set();
    for (const dh of [-48,-26,-3,0,3,26,48]) cands.add(tzOffsetAtInstant(iana, localAsUtc + dh*3600000));
    const real = [...cands].filter((off) => tzOffsetAtInstant(iana, localAsUtc - off*60000) === off);
    if (real.length === 0) return { kind: "nonexistent", offsets: [...cands] };
    if (real.length > 1) return { kind: "ambiguous", offsets: real.sort((a,b)=>b-a) };
    return { kind: "normal", offsets: real };
  } catch { return { kind: "unknown", offsets: [] }; }
}
