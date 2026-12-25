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
// Stage 5a the server runs Swiss Ephemeris 3 / DE441 while the browser
// still runs 2.10.03 / DE431, so the wording names both generations
// and the 0.01° tolerance instead of claiming "the same ephemeris".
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
    off: "Drift alarm is not switched on for this site yet. The chart shown is the on-device calculation (the primary engine), verified against PyJHora 5.0.8 — a server running Swiss Ephemeris 3 (JPL DE441, vs this browser's 2.10.03 / DE431) would only flag disagreement between the two implementations beyond 0.01°; it would not be a second opinion on the astrology.",
    optout: "Cloud cross-check is OFF (your choice in Advanced settings) — this chart was calculated entirely on your device and no birth details were sent anywhere. Switching the check on sends the birth date, time and coordinates to the verification API for that one comparison; the API stores nothing.",
    asleep: "Drift alarm unavailable right now — the free cloud service may be asleep. The chart shown is the on-device calculation (the primary engine); the server check only flags disagreement beyond 0.01° between this browser's Swiss Ephemeris 2.10.03 (DE431) and the server's Swiss Ephemeris 3 (DE441), so its silence is not an error and nothing is wrong with this chart.",
    matched: (tol) => `Drift alarm: matched ✓ — a second, independent implementation (Swiss Ephemeris 3 / DE441 on the server, vs this browser's 2.10.03 / DE431) agrees with this device within ${tol}° on the Lagna and every graha. This checks the arithmetic only, not the astrology — the chart shown is always the on-device one.`,
    delta: (parts, tol) => `Drift alarm: a real difference was found — ${parts}. Tolerance is ${tol}°. The on-device chart is shown; please report this if it repeats.`,
    differsBy: (name, d) => `${name} differs by ${d}°`,
  },
  hi: {
    off: "ड्रिफ्ट अलार्म इस साइट के लिए अभी चालू नहीं है। दिखाई गई कुंडली इस डिवाइस की गणना है (मुख्य इंजन), जो PyJHora 5.0.8 से सत्यापित है — Swiss Ephemeris 3 (JPL DE441; यह ब्राउज़र 2.10.03 / DE431 चलाता है) चलाने वाला सर्वर केवल 0.01° से अधिक असहमति बताएगा; वह ज्योतिष पर दूसरी राय नहीं होगी।",
    optout: "क्लाउड क्रॉस-चेक बंद है (उन्नत सेटिंग में आपकी पसंद) — यह कुंडली पूरी तरह आपके डिवाइस पर ही गणना की गई है और कोई जन्म विवरण कहीं नहीं भेजा गया। चेक चालू करने पर उस एक तुलना के लिए जन्म तिथि, समय और निर्देशांक सत्यापन API को भेजे जाते हैं; API कुछ भी संग्रहीत नहीं करता।",
    asleep: "ड्रिफ्ट अलार्म अभी उपलब्ध नहीं है — मुफ़्त क्लाउड सेवा सो रही हो सकती है (may be asleep)। दिखाई गई कुंडली इस डिवाइस की गणना है (मुख्य इंजन); सर्वर-जाँच केवल इस ब्राउज़र के Swiss Ephemeris 2.10.03 (DE431) और सर्वर के Swiss Ephemeris 3 (DE441) के बीच 0.01° से अधिक असहमति बताती है, इसलिए उसकी चुप्पी कोई त्रुटि नहीं है और इस कुंडली में कुछ गलत नहीं है।",
    matched: (tol) => `ड्रिफ्ट अलार्म: matched ✓ — दूसरा, स्वतंत्र कार्यान्वयन (सर्वर पर Swiss Ephemeris 3 / DE441; यह ब्राउज़र 2.10.03 / DE431 चलाता है) इस डिवाइस से लग्न और हर ग्रह पर ${tol}° के भीतर सहमत है। यह केवल गणित की जाँच है, ज्योतिष की नहीं — दिखाई जाने वाली कुंडली हमेशा इस डिवाइस वाली ही होती है।`,
    delta: (parts, tol) => `ड्रिफ्ट अलार्म: एक वास्तविक अंतर (real difference) मिला — ${parts}। सहनसीमा ${tol}° है। इस डिवाइस की कुंडली ही दिखाई गई है; यह दोबारा हो तो कृपया बताएं।`,
    differsBy: (name, d) => `${name} में ${d}° का अंतर`,
  },
  mr: {
    off: "ड्रिफ्ट अलार्म या साइटसाठी अद्याप चालू नाही. दाखवलेली कुंडली या डिव्हाइसची गणना आहे (मुख्य इंजिन), PyJHora 5.0.8 ने पडताळलेली — Swiss Ephemeris 3 (JPL DE441; हा ब्राउझर 2.10.03 / DE431 चालवतो) चालवणारा सर्व्हर फक्त 0.01° पेक्षा जास्त असहमती दाखवेल; ती ज्योतिषावर दुसरे मत नसेल.",
    optout: "क्लाउड क्रॉस-चेक बंद आहे (प्रगत सेटिंग्जमधील तुमची निवड) — ही कुंडली पूर्णपणे तुमच्या डिव्हाइसवरच गणली गेली आहे आणि कोणतीही जन्म-माहिती कुठेही पाठवली गेली नाही. चेक चालू केल्यावर त्या एका तुलनेसाठी जन्मतारीख, वेळ आणि निर्देशांक सत्यापन API कडे पाठवले जातात; API काहीही साठवत नाही.",
    asleep: "ड्रिफ्ट अलार्म सध्या अनुपलब्ध आहे — मोफत क्लाउड सेवा झोपलेली असू शकते. दाखवलेली कुंडली या डिव्हाइसची गणना आहे (मुख्य इंजिन); सर्व्हर-तपासणी फक्त या ब्राउझरच्या Swiss Ephemeris 2.10.03 (DE431) आणि सर्व्हरच्या Swiss Ephemeris 3 (DE441) मधील 0.01° पेक्षा जास्त असहमती दाखवते, म्हणून तिची शांतता चूक नाही आणि या कुंडलीत काहीही चूक नाही.",
    matched: (tol) => `ड्रिफ्ट अलार्म: matched ✓ — दुसरी, स्वतंत्र अंमलबजावणी (सर्व्हरवर Swiss Ephemeris 3 / DE441; हा ब्राउझर 2.10.03 / DE431 चालवतो) या डिव्हाइसशी लग्न आणि प्रत्येक ग्रहावर ${tol}° च्या आत सहमत आहे. ही फक्त गणिताची तपासणी आहे, ज्योतिषाची नाही — दाखवली जाणारी कुंडली नेहमी या डिव्हाइसचीच असते.`,
    delta: (parts, tol) => `ड्रिफ्ट अलार्म: खरा फरक सापडला — ${parts}. सहनसीमा ${tol}° आहे. या डिव्हाइसची कुंडली दाखवली आहे; पुन्हा झाले तर कृपया कळवा.`,
    differsBy: (name, d) => `${name} मध्ये ${d}° चा फरक`,
  },
  ta: {
    off: "டிரிஃப்ட் அலாரம் இந்த தளத்திற்கு இன்னும் இயக்கப்படவில்லை. காட்டப்படும் ஜாதகம் இந்த சாதனத்தின் கணக்கீடு (முதன்மை எஞ்சின்), PyJHora 5.0.8 ஆல் சரிபார்க்கப்பட்டது — Swiss Ephemeris 3 (JPL DE441; இந்த உலாவி 2.10.03 / DE431 இயக்குகிறது) இயக்கும் சர்வர் 0.01° க்கும் மேற்பட்ட வேறுபாட்டை மட்டுமே காட்டும்; அது ஜோதிடத்தின் மீதான இரண்டாவது கருத்து அல்ல.",
    optout: "கிளவுட் குறுக்கு-சரிபார்ப்பு அணைக்கப்பட்டுள்ளது (மேம்பட்ட அமைப்புகளில் உங்கள் தேர்வு) — இந்த ஜாதகம் முழுவதும் உங்கள் சாதனத்திலேயே கணக்கிடப்பட்டது, எந்தப் பிறப்பு விவரமும் எங்கும் அனுப்பப்படவில்லை. சரிபார்ப்பை இயக்கினால், அந்த ஒரு ஒப்பீட்டிற்காகப் பிறந்த தேதி, நேரம் மற்றும் ஆயங்கள் சரிபார்ப்பு API க்கு அனுப்பப்படும்; API எதையும் சேமிப்பதில்லை.",
    asleep: "டிரிஃப்ட் அலாரம் இப்போது கிடைக்கவில்லை — இலவச கிளவுட் சேவை தூங்கிக்கொண்டிருக்கலாம். காட்டப்படும் ஜாதகம் இந்த சாதனத்தின் கணக்கீடு (முதன்மை எஞ்சின்); சர்வர் சரிபார்ப்பு இந்த உலாவியின் Swiss Ephemeris 2.10.03 (DE431) மற்றும் சர்வரின் Swiss Ephemeris 3 (DE441) இடையே 0.01° க்கும் மேற்பட்ட வேறுபாட்டை மட்டுமே காட்டுகிறது, எனவே அதன் அமைதி ஒரு பிழை அல்ல, இந்த ஜாதகத்தில் எதுவும் தவறில்லை.",
    matched: (tol) => `டிரிஃப்ட் அலாரம்: matched ✓ — இரண்டாவது, சுயாதீன செயலாக்கம் (சர்வரில் Swiss Ephemeris 3 / DE441; இந்த உலாவி 2.10.03 / DE431 இயக்குகிறது) இந்த சாதனத்துடன் லக்னம் மற்றும் ஒவ்வொரு கிரகத்திலும் ${tol}° க்குள் ஒத்துப்போகிறது. இது கணிதத்தை மட்டுமே சரிபார்க்கிறது, ஜோதிடத்தை அல்ல — காட்டப்படும் ஜாதகம் எப்போதும் இந்த சாதனத்தினுடையதே.`,
    delta: (parts, tol) => `டிரிஃப்ட் அலாரம்: உண்மையான வித்தியாசம் கண்டறியப்பட்டது — ${parts}. சகிப்புத்தன்மை ${tol}°. இந்த சாதனத்தின் ஜாதகம் காட்டப்படுகிறது; மீண்டும் நடந்தால் தெரிவிக்கவும்.`,
    differsBy: (name, d) => `${name} இல் ${d}° வித்தியாசம்`,
  }
};
export function auditNoteText(result, configured, lang = "en", userOff = false) {
  const S = AUDIT_STRINGS[lang] || AUDIT_STRINGS.en;
  if (userOff) return { state: "optout", text: S.optout };
  if (!configured) return { state: "unavailable", text: S.off };
  if (!result) return { state: "unavailable", text: S.asleep };
  if (result.state === "matched") return { state: "matched", text: S.matched(RECONCILE_TOLERANCE_DEG) };
  const parts = result.diffs.map((d) => S.differsBy(d.name, d.diff.toFixed(3))).join("; ");
  return { state: "delta", text: S.delta(parts, RECONCILE_TOLERANCE_DEG) };
}
