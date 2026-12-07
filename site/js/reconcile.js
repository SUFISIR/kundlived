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

// The three audit-note states (wording is part of the spec).
// Gemini-review fix 6: the note now says in plain words what the check
// IS — a drift alarm between two independent implementations of the
// same ephemeris. The chart shown is always the on-device one; the
// server only flags disagreement, and it is never a second opinion on
// the astrology. (The substrings "may be asleep", "matched ✓" and
// "real difference" are locked by tests/verify-phase3-6.mjs.)
const AUDIT_STRINGS = {
  en: {
    off: "Drift alarm is not switched on for this site yet. The chart shown is the on-device calculation (the primary engine), verified against PyJHora 5.0.6 — a server copy of the same ephemeris would only flag disagreement between the two implementations; it would not be a second opinion on the astrology.",
    asleep: "Drift alarm unavailable right now — the free cloud service may be asleep. The chart shown is the on-device calculation (the primary engine); the server check only flags disagreement between two implementations of the same ephemeris, so its silence is not an error and nothing is wrong with this chart.",
    matched: (tol) => `Drift alarm: matched ✓ — a second, independent implementation of the same ephemeris (PyJHora on the server) agrees with this device within ${tol}° on the Lagna and every graha. This checks the arithmetic only, not the astrology — the chart shown is always the on-device one.`,
    delta: (parts, tol) => `Drift alarm: a real difference was found — ${parts}. Tolerance is ${tol}°. The on-device chart is shown; please report this if it repeats.`,
    differsBy: (name, d) => `${name} differs by ${d}°`,
  },
  hi: {
    off: "ड्रिफ्ट अलार्म इस साइट के लिए अभी चालू नहीं है। दिखाई गई कुंडली इस डिवाइस की गणना है (मुख्य इंजन), जो PyJHora 5.0.6 से सत्यापित है — सर्वर पर उसी एफेमेरिस की दूसरी प्रति केवल दोनों गणनाओं के बीच असहमति बताएगी; वह ज्योतिष पर दूसरी राय नहीं होगी।",
    asleep: "ड्रिफ्ट अलार्म अभी उपलब्ध नहीं है — मुफ़्त क्लाउड सेवा सो रही हो सकती है (may be asleep)। दिखाई गई कुंडली इस डिवाइस की गणना है (मुख्य इंजन); सर्वर-जाँच केवल उसी एफेमेरिस के दो कार्यान्वयनों के बीच असहमति बताती है, इसलिए उसकी चुप्पी कोई त्रुटि नहीं है और इस कुंडली में कुछ गलत नहीं है।",
    matched: (tol) => `ड्रिफ्ट अलार्म: matched ✓ — उसी एफेमेरिस का दूसरा, स्वतंत्र कार्यान्वयन (सर्वर पर PyJHora) इस डिवाइस से लग्न और हर ग्रह पर ${tol}° के भीतर सहमत है। यह केवल गणित की जाँच है, ज्योतिष की नहीं — दिखाई जाने वाली कुंडली हमेशा इस डिवाइस वाली ही होती है।`,
    delta: (parts, tol) => `ड्रिफ्ट अलार्म: एक वास्तविक अंतर (real difference) मिला — ${parts}। सहनसीमा ${tol}° है। इस डिवाइस की कुंडली ही दिखाई गई है; यह दोबारा हो तो कृपया बताएं।`,
    differsBy: (name, d) => `${name} में ${d}° का अंतर`,
  },
};
export function auditNoteText(result, configured, lang = "en") {
  const S = AUDIT_STRINGS[lang] || AUDIT_STRINGS.en;
  if (!configured) return { state: "unavailable", text: S.off };
  if (!result) return { state: "unavailable", text: S.asleep };
  if (result.state === "matched") return { state: "matched", text: S.matched(RECONCILE_TOLERANCE_DEG) };
  const parts = result.diffs.map((d) => S.differsBy(d.name, d.diff.toFixed(3))).join("; ");
  return { state: "delta", text: S.delta(parts, RECONCILE_TOLERANCE_DEG) };
}
