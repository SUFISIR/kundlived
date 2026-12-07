/**
 * aspects.js — Graha Drishti (whole-sign aspects) for tap-to-inspect.
 *
 * Classical Parashari rule (BPHS aspect chapters, as universally
 * taught): every graha aspects the 7th house from the house it
 * occupies; three grahas hold additional special aspects —
 *   Mars    → 4th and 8th
 *   Jupiter → 5th and 9th
 *   Saturn  → 3rd and 10th
 * Offsets below are (ordinal − 1) counted from the graha's own house:
 * 7th = +6, Mars +3/+7, Jupiter +4/+8, Saturn +2/+9.
 *
 * Rahu / Ketu convention (declared, not hidden): this site draws the
 * nodes with the 7th aspect only. Some traditions also give Rahu the
 * 5th and 9th aspects (a Jaimini-flavoured extension); KundliVed does
 * not mix the two rule sets silently — the convention is printed in
 * the chart panel's aspect note and in the node detail cards.
 *
 * Pure functions — no DOM, no engine. Houses are 1..12 counted from
 * the Lagna of whichever chart is on screen (D1 or D9).
 */

export const ASPECT_OFFSETS = {
  Sun: [6],
  Moon: [6],
  Mars: [3, 6, 7],
  Mercury: [6],
  Jupiter: [4, 6, 8],
  Venus: [6],
  Saturn: [2, 6, 9],
  Rahu: [6],
  Ketu: [6],
};

/** Houses (1..12) that `name`, sitting in `house`, aspects. */
export function aspectedHouses(name, house) {
  const offs = ASPECT_OFFSETS[name];
  if (!offs || !(house >= 1 && house <= 12)) return [];
  return offs.map((o) => ((house - 1 + o) % 12) + 1);
}

/** The aspect ordinals (7 for the 7th, …) in the same order. */
export function aspectOrdinals(name) {
  return (ASPECT_OFFSETS[name] || []).map((o) => o + 1);
}
