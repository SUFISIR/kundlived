/**
 * dasha-tree.js — active-period resolution over the Vimshottari tree.
 *
 * Boundary rule (stated on the page): a period is active at an
 * instant when  start <= instant < end  — the same half-open
 * convention the engine itself uses for its isCurrent flags
 * (kundli.js: nowJd >= start && nowJd < end). A date picked in the
 * Jump-to-Date control is read as the START of that calendar day in
 * the chart's own timezone (local midnight), converted to a Julian
 * Day here.
 *
 * Pure functions over plain period rows ({ startJd, endJd, lord,
 * antardashas? }) — the rows are the engine's own computed data;
 * nothing is recomputed in this module.
 */

/** The row active at `jd` (start <= jd < end), or null. */
export function findActivePeriod(rows, jd) {
  if (!rows) return null;
  return rows.find((r) => jd >= r.startJd && jd < r.endJd) || null;
}

/** { md, ad } active at `jd` over the mahadasha list, or null when
 * the instant falls outside the computed Vimshottari span. */
export function findActiveChain(mahadashas, jd) {
  const md = findActivePeriod(mahadashas, jd);
  if (!md) return null;
  const ad = findActivePeriod(md.antardashas, jd);
  if (!ad) return null;
  return { md, ad };
}

/** Julian Day of local midnight at the start of an ISO calendar
 * date ("YYYY-MM-DD") in a fixed offset (minutes east of UTC). */
export function localMidnightJd(isoDate, tzOffsetMinutes) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000 + 2440587.5 - (tzOffsetMinutes || 0) / 1440;
}
