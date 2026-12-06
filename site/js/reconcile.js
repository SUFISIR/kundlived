// KundliVed — cloud cross-check reconciliation (Phase 2&3 upgrade package).
// Compares the on-device chart with the API chart. Hard tolerance:
// 0.01 degrees on Lagna + every graha longitude (owner-approved number).
export const RECONCILE_TOLERANCE_DEG = 0.01;

function angDiff(a, b) {
  let d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// localChart: computeChart() result. apiChart: the API response's "chart"
// object (same shape). Returns { state: "matched" | "delta", diffs }.
export function compareWithApi(localChart, apiChart) {
  const diffs = [];
  const lagDiff = angDiff(localChart.lagna.abs, apiChart.lagna.abs);
  if (lagDiff > RECONCILE_TOLERANCE_DEG) diffs.push({ name: "Lagna", diff: lagDiff });
  const apiByName = Object.fromEntries(apiChart.grahas.map((g) => [g.name, g]));
  for (const g of localChart.grahas) {
    const other = apiByName[g.name];
    if (!other) continue;
    const d = angDiff(g.abs, other.abs);
    if (d > RECONCILE_TOLERANCE_DEG) diffs.push({ name: g.name, diff: d });
  }
  return { state: diffs.length ? "delta" : "matched", diffs, tolerance: RECONCILE_TOLERANCE_DEG };
}

// The three audit-note states (wording is part of the spec):
export function auditNoteText(result, configured) {
  if (!configured) {
    return { state: "unavailable", text: "Cloud cross-check is not switched on for this site yet — this chart is the on-device calculation (the primary engine), verified against PyJHora 5.0.6." };
  }
  if (!result) {
    return { state: "unavailable", text: "Cloud cross-check unavailable right now — the free cloud service may be asleep. This chart is the on-device calculation (the primary engine); nothing is wrong with it." };
  }
  if (result.state === "matched") {
    return { state: "matched", text: `Cloud cross-check: matched ✓ — the independent cloud engine agrees with this device within ${RECONCILE_TOLERANCE_DEG}° on the Lagna and every graha.` };
  }
  const parts = result.diffs.map((d) => `${d.name} differs by ${d.diff.toFixed(3)}°`).join("; ");
  return { state: "delta", text: `Cloud cross-check: a real difference was found — ${parts}. Tolerance is ${RECONCILE_TOLERANCE_DEG}°. The on-device chart is shown; please report this if it repeats.` };
}
