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

// The audit-note states (wording is part of the spec).
// Gemini-review fix 6: the note now says in plain words what the check
// IS — a drift alarm between two independent implementations. Since
// Stage 5a put the server on Swiss Ephemeris 3 / DE441 and Stage 5b
// brought the browser to 3.02.00 / DE441 as well; the wording names
// both sides and the 0.01° tolerance instead of claiming identity.
// The chart shown is always the on-device one; the
// server only flags disagreement, and it is never a second opinion on
// the astrology. (The substrings "may be asleep", "matched ✓" and
// "real difference" are locked by tests/verify-phase3-6.mjs.)
// Audit round (Dec 2026): a fourth state, "optout" — the cloud
// cross-check is strictly opt-in (Advanced settings, default OFF).
// While off, cloudCrossCheck returns before any fetch: no birth data
// leaves the device, and this note says exactly that.
const AUDIT_STRINGS = {
  en: {
    off: "Drift alarm is not switched on for this site yet. The chart shown is the on-device calculation (the primary engine), verified against PyJHora 5.0.8 — a server running Swiss Ephemeris 3 (JPL DE441, vs this browser's 3.02.00 / DE441) would only flag disagreement between the two implementations beyond 0.01°; it would not be a second opinion on the astrology.",
    optout: "Cloud cross-check is OFF (your choice in Advanced settings) — this chart was calculated entirely on your device and no birth details were sent anywhere. Switching the check on sends the birth date, time and coordinates to the verification API for that one comparison; the API stores nothing.",
    asleep: "Drift alarm unavailable right now — the free cloud service may be asleep. The chart shown is the on-device calculation (the primary engine); the server check only flags disagreement beyond 0.01° between this browser's Swiss Ephemeris 3.02.00 (DE441) and the server's Swiss Ephemeris 3 (DE441), so its silence is not an error and nothing is wrong with this chart.",
    matched: (tol) => `Drift alarm: matched ✓ — a second, independent implementation (Swiss Ephemeris 3 / DE441 on the server, vs this browser's 3.02.00 / DE441) agrees with this device within ${tol}° on the Lagna and every graha. This checks the arithmetic only, not the astrology — the chart shown is always the on-device one.`,
    delta: (parts, tol) => `Drift alarm: a real difference was found — ${parts}. Tolerance is ${tol}°. The on-device chart is shown; please report this if it repeats.`,
    differsBy: (name, d) => `${name} differs by ${d}°`,
  },
  hi: {
    off: "ड्रिफ्ट अलार्म इस साइट के लिए अभी चालू नहीं है। दिखाई गई कुंडली इस डिवाइस की गणना है (मुख्य इंजन), जो PyJHora 5.0.8 से सत्यापित है — Swiss Ephemeris 3 (JPL DE441; यह ब्राउज़र 3.02.00 / DE441 चलाता है) चलाने वाला सर्वर केवल 0.01° से अधिक असहमति बताएगा; वह ज्योतिष पर दूसरी राय नहीं होगी।",
    optout: "क्लाउड क्रॉस-चेक बंद है (उन्नत सेटिंग में आपकी पसंद) — यह कुंडली पूरी तरह आपके डिवाइस पर ही गणना की गई है और कोई जन्म विवरण कहीं नहीं भेजा गया। चेक चालू करने पर उस एक तुलना के लिए जन्म तिथि, समय और निर्देशांक सत्यापन API को भेजे जाते हैं; API कुछ भी संग्रहीत नहीं करता।",
    asleep: "ड्रिफ्ट अलार्म अभी उपलब्ध नहीं है — मुफ़्त क्लाउड सेवा सो रही हो सकती है (may be asleep)। दिखाई गई कुंडली इस डिवाइस की गणना है (मुख्य इंजन); सर्वर-जाँच केवल इस ब्राउज़र के Swiss Ephemeris 3.02.00 (DE441) और सर्वर के Swiss Ephemeris 3 (DE441) के बीच 0.01° से अधिक असहमति बताती है, इसलिए उसकी चुप्पी कोई त्रुटि नहीं है और इस कुंडली में कुछ गलत नहीं है।",
    matched: (tol) => `ड्रिफ्ट अलार्म: matched ✓ — दूसरा, स्वतंत्र कार्यान्वयन (सर्वर पर Swiss Ephemeris 3 / DE441; यह ब्राउज़र 3.02.00 / DE441 चलाता है) इस डिवाइस से लग्न और हर ग्रह पर ${tol}° के भीतर सहमत है। यह केवल गणित की जाँच है, ज्योतिष की नहीं — दिखाई जाने वाली कुंडली हमेशा इस डिवाइस वाली ही होती है।`,
    delta: (parts, tol) => `ड्रिफ्ट अलार्म: एक वास्तविक अंतर (real difference) मिला — ${parts}। सहनसीमा ${tol}° है। इस डिवाइस की कुंडली ही दिखाई गई है; यह दोबारा हो तो कृपया बताएं।`,
    differsBy: (name, d) => `${name} में ${d}° का अंतर`,
  }};
export function auditNoteText(result, configured, lang = "en", userOff = false) {
  const S = AUDIT_STRINGS[lang] || AUDIT_STRINGS.en;
  if (userOff) return { state: "optout", text: S.optout };
  if (!configured) return { state: "unavailable", text: S.off };
  if (!result) return { state: "unavailable", text: S.asleep };
  if (result.state === "matched") return { state: "matched", text: S.matched(RECONCILE_TOLERANCE_DEG) };
  const parts = result.diffs.map((d) => S.differsBy(d.name, d.diff.toFixed(3))).join("; ");
  return { state: "delta", text: S.delta(parts, RECONCILE_TOLERANCE_DEG) };
}
