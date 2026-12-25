// KundliVed — Complete Analysis panels (Dec 2026): renders Phase 1
// (Nadi deep, Vastu, Rahu-Ketu axis, Nakshatra deep, 16-chart summary,
// combined analysis, modern remedies) and Phase 2 (functional nature,
// conditional dashas, double transit, gochar vedha/kakshya, expanded
// yogas, profession, muhurta activity) from the pure modules.
// Dashakoota renders in the Matching panel (app.js).
// Every panel prints its source/label; no accuracy percentages, no
// death prediction, no fear-selling.
import { bnnDeepReading, nadiAmsaTable, PALM_LEAF_GUIDE } from "./nadi.js";
import { evaluateVastu, VASTU_RULES, DIRECTIONS } from "./vastu.js";
import { rahuKetuAxis, nakshatraDeep } from "./axis-nakshatra.js";
import { shodashavargaSummary, combinedAnalysis } from "./summary16.js";
import { modernRemedies, SITUATIONS } from "./remedies-modern.js";
import { functionalNature, conditionalDashas, doubleTransitWindows, gocharVedha, kakshyaBindu } from "./phase2a.js";
import { expandedYogas, professionPanel, muhurtaActivity, MUHURTA_ACTIVITY_NAMES, dashakoota } from "./phase2b.js";
export { dashakoota };
import { SIGNS } from "./kundli.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tbl = (head, rows, caption="") => `<div class="table-scroll"><table class="kv-table">${caption?`<caption>${esc(caption)}</caption>`:""}<thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const note = (t) => `<p class="note-text">${esc(t)}</p>`;
let panelSeq=0;
const panel = (title, body) => { const id="deep-panel-"+(++panelSeq); return `<details class="deep-panel" id="${id}" open><summary class="panel-head" style="margin-top:1.2rem"><h3 style="display:inline">${esc(title)}</h3></summary>${body}</details>`; };
// In-sign degree display: never round up to an impossible 30.0°.
const deg = (d) => Math.min(Math.max(d, 0), 29.99).toFixed(2) + "°";
// Panel-title i18n (HI/MR/TA); body notes remain English and are
// labelled as such in the section intro by app.js.
const TITLES = {
  hi: { nadi: "नाड़ी — भृगु नंदी गहन पठन + चंद्र कला अंश", axis: "राहु–केतु अक्ष", nakshatra: "नक्षत्र गहन — पद, तारा बल, गंडांत", s16: "षोडशवर्ग — सभी 16 चार्ट एक स्थान पर", functional: "कार्यात्मक प्रकृति", conditional: "सशर्त दशाएँ", yoga: "विस्तारित योग जाँच", profession: "व्यवसाय पैनल", vedha: "गोचर वेध आज", doubleTransit: "द्वि-गोचर खिड़कियाँ — गुरु + शनि", muhurta: "मुहूर्त गतिविधि जाँच", kakshya: "कक्ष्या बिंदु — गोचर समर्थन", remedies: "उपाय — तार्किक, व्यावहारिक, आधुनिक", combined: "सम्पूर्ण विश्लेषण — संयुक्त पूर्ण विश्लेषण" },
  mr: { nadi: "नाडी — भृगु नंदी सखोल वाचन + चंद्र कला अंश", axis: "राहू–केतू अक्ष", nakshatra: "नक्षत्र सखोल — पद, तारा बल, गंडांत", s16: "षोडशवर्ग — सर्व 16 चार्ट एकाच ठिकाणी", functional: "कार्यात्मक स्वभाव", conditional: "अटींसह दशा", yoga: "विस्तारित योग तपासणी", profession: "व्यवसाय पॅनेल", vedha: "गोचर वेध आज", doubleTransit: "द्वि-गोचर खिडक्या — गुरु + शनी", muhurta: "मुहूर्त क्रिया तपासणी", kakshya: "कक्ष्या बिंदू — गोचर आधार", remedies: "उपाय — तार्किक, व्यावहारिक, आधुनिक", combined: "संपूर्ण विश्लेषण — एकत्रित पूर्ण विश्लेषण" },
  ta: { nadi: "நாடி — பிருகு நந்தி ஆழ் வாசிப்பு + சந்திர கலா அம்சம்", axis: "ராகு–கேது அச்சு", nakshatra: "நட்சத்திர ஆழம் — பாதம், தாரா பலம், கண்டாந்தம்", s16: "ஷோடசவர்க்கம் — 16 வரைபடங்களும் ஒரே இடத்தில்", functional: "செயல்பாட்டு இயல்பு", conditional: "நிபந்தனை தசைகள்", yoga: "விரிவாக்கப்பட்ட யோக சோதனை", profession: "தொழில் பலகை", vedha: "கோசார வேதை இன்று", doubleTransit: "இரட்டை கோசார சாளரங்கள் — குரு + சனி", muhurta: "முகூர்த்த செயல் சோதனை", kakshya: "கக்ஷ்யா பிந்து — கோசார ஆதரவு", remedies: "பரிகாரம் — தர்க்கரீதியான, நடைமுறை, நவீன", combined: "சம்பூர்ண விச்லேஷணம் — ஒருங்கிணைந்த முழு பகுப்பாய்வு" },
};

const SIGN_LORDS = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
// Attach each dasha lord's natal house + owned houses/signs so the
// double-transit full condition can actually be evaluated in the UI.
function enrichDasha(periods, chart) {
  return periods.map((d) => {
    const g = chart.grahas.find((x) => x.name === d.lord);
    const ownedSigns = SIGN_LORDS.map((l, i) => l === d.lord ? i : -1).filter((i) => i >= 0);
    const houses = new Set();
    if (g) houses.add(g.house);
    for (const sgn of ownedSigns) houses.add(((sgn - chart.lagna.sign + 12) % 12) + 1);
    const yr = (v) => typeof v === "number" ? v : (() => { const t = Date.parse(v); const y = new Date(t).getUTCFullYear(); return y + (t - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)); })();
    return { lord: d.lord, start: yr(d.start), end: yr(d.end), houses: [...houses], signs: [...ownedSigns, ...(g ? [g.sign] : [])] };
  });
}

export function renderDeepPanels(chart, adv, opts = {}) {
  const birthYear = opts.birthYear || null;
  const T = TITLES[opts.lang] || {};
  const ttl = (key, en) => T[key] ? `${T[key]} (${en})` : en;
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const out = [];

  /* ---- 1. Nadi deep ---- */
  try {
    const bnn = bnnDeepReading(chart, { birthYear });
    const karakaRows = bnn.karakas.map((k) => {
      const links = [...(k.links.trinal159 || []), ...(k.links.adjacent212 || []), ...(k.links.seventh || [])]
        .map((l) => `${l.graha} (${l.directionFamily || l.relation})`).join(", ") || "—";
      return `<tr><td><strong>${esc(k.graha)}</strong></td><td>${esc(k.topicLabel)}</td><td>${esc(k.signName)} ${deg(k.degree)}</td><td>${esc(links)}</td></tr>`;
    });
    const lines = bnn.karakas.flatMap((k) => k.lines || []).map((l) => `<p>${esc(l)}</p>`).join("") + note(bnn.transitNote || "") + note(bnn.evidenceNote || "");
    const amsa = nadiAmsaTable(chart);
    const amsaRows = amsa.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.signName)} ${deg(r.degreeInSign)}</td><td class="num">${r.equal.amsaNumber}</td><td class="num">${r.unequal ? r.unequal.amsaNumber : "—"}</td><td>${r.equal.boundaryDistanceArcmin < 2 ? "⚠ near edge (" + r.equal.boundaryDistanceArcmin.toFixed(1) + "′)" : r.equal.boundaryDistanceArcmin.toFixed(1) + "′ from edge"}</td></tr>`);
    const guide = PALM_LEAF_GUIDE;
    out.push(panel(ttl("nadi", "Nadi — Bhrigu Nandi deep reading + Chandra Kala amsa"),
      note(bnn.label) +
      tbl(["Karaka", "Signifies", "Placement", "Linked grahas (1-5-9 / 2-12 / 7th)"], karakaRows) + lines +
      note(amsa.label) +
      tbl(["Point", "Position", "Amsa (equal 12′)", "Amsa (unequal)", "Boundary"], amsaRows) +
      `<details class="math-source"><summary>Asli taad-patra (palm-leaf) Nadi — honest guide</summary>` +
      note(guide.honestStatement || guide.statement || "") +
      (guide.howItWorks || []).map((s) => `<p>${esc(typeof s === "string" ? s : s.text || "")}</p>`).join("") +
      (guide.fraudWarnings || []).map((s) => `<p>⚠ ${esc(typeof s === "string" ? s : s.text || "")}</p>`).join("") +
      (guide.kandams ? note("Kandams (chapters): " + JSON.stringify(guide.kandams)) : "") + (guide.questionsToAsk || []).map((s) => `<p>• ${esc(typeof s === "string" ? s : s.text || "")}</p>`).join("") +
      `</details>`));
  } catch (e) { out.push(panel("Nadi", note("Nadi panel unavailable: " + e.message))); }

  /* ---- 2. Rahu-Ketu axis + Nakshatra deep ---- */
  try {
    const ax = rahuKetuAxis(chart);
    const interp = [...(ax.interpretation?.tradition || []), ...(ax.interpretation?.modern || [])]
      .map((l) => `<p>${esc(typeof l === "string" ? l : l.text)}</p>`).join("");
    out.push(panel(ttl("axis", `Rahu–Ketu axis ${ax.axis} (tradition / modern, labelled)`),
      `<p>Rahu in ${esc(ax.rahu.signName)} (house ${ax.rahu.house}, ${esc(ax.rahu.nakshatra.name)} pada ${ax.rahu.nakshatra.pada}), dispositor ${esc(ax.rahu.dispositor.name)} in house ${ax.rahu.dispositor.house}. Ketu in ${esc(ax.ketu.signName)} (house ${ax.ketu.house}, ${esc(ax.ketu.nakshatra.name)} pada ${ax.ketu.nakshatra.pada}), dispositor ${esc(ax.ketu.dispositor.name)} in house ${ax.ketu.dispositor.house}.</p>` + interp +
      note("The 12 axis placements are read as tradition/modern synthesis, labelled as such. Kaal Sarp is a later construct and is not computed or used to frighten here.")));
    const nk = nakshatraDeep(chart);
    const nkRows = nk.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.nakshatra.name)} p${r.nakshatra.pada}</td><td>${esc(r.nakshatra.padaNavamsaSignName)}</td><td>${esc(r.vimshottari.lord)} (${r.vimshottari.years}y)</td><td>${esc(r.taraFromMoon.name)} — ${esc(r.taraFromMoon.quality)}</td><td>${r.gandanta.flag ? "⚠ Gandanta zone" : "—"}</td></tr>`);
    out.push(panel(ttl("nakshatra", "Nakshatra deep — pada, Tara Bala, Gandanta"),
      note("Pada = navamsa bridge; Tara Bala from Muhurta Chintamani 4.11–13. The reel phrase “12H→12C” has no classical source found and is not claimed here.") +
      tbl(["Point", "Nakshatra", "Pada-navamsa", "Vimshottari lord", "Tara from Moon", "Gandanta"], nkRows)));
  } catch (e) { out.push(panel("Rahu–Ketu / Nakshatra", note("Unavailable: " + e.message))); }

  /* ---- 3. 16-chart summary ---- */
  try {
    const s16 = shodashavargaSummary(chart, adv);
    const rows = (s16.vargas || s16.rows || []).map((v) => `<tr><td><strong>D${v.factor}</strong> ${esc(v.name || "")}</td><td>${esc(v.purpose || "")}</td><td>${esc(v.lagnaSignName || SIGNS[v.lagnaSign] || "")}</td><td>${esc(Object.entries(v.grahas||{}).filter(([,g])=>g.vargottama).map(([n])=>n).join(", ") || "—")}</td><td>${esc(v.boundaryNote || v.sensitivity || "")}</td></tr>`);
    out.push(panel(ttl("s16", "Shodashavarga — all 16 charts in one place (BPHS ch. 6–7)"),
      note(s16.boundaryNote || "Higher vargas flip on small birth-time errors; treat D40/D45/D60 as time-sensitive.") +
      tbl(["Varga", "Classical purpose", "Lagna sign", "Vargottama grahas", "Sensitivity"], rows)));
  } catch (e) { out.push(panel("16 charts", note("Unavailable: " + e.message))); }

  /* ---- 4. Functional nature + conditional dashas ---- */
  try {
    const fn = functionalNature(chart.lagna.sign);
    const rows = fn.grahas.map((g) => `<tr><td><strong>${esc(g.name)}</strong></td><td>${esc(g.class)}</td><td>${[g.flags.yogakaraka && "Yogakaraka", g.flags.maraka && "Maraka", g.flags.badhaka && "Badhaka"].filter(Boolean).join(" ") || "—"}</td><td class="note-text">${esc(g.reasons.join(" "))}</td></tr>`);
    out.push(panel(ttl("functional", `Functional nature for ${fn.lagna} Lagna (Laghu Parashari / BPHS 34)`),
      tbl(["Graha", "Nature", "Flags", "Reason (rule)"], rows)));
    const cd = conditionalDashas(chart, moon.abs);
    const cdRows = cd.systems.map((s) => `<tr><td><strong>${esc(s.name)}</strong> (${esc(s.verse)})</td><td class="num">${s.totalYears}y</td><td>${esc(s.condition.status)}</td><td class="note-text">${esc(s.condition.reason)}</td><td>${esc(s.seed?.startingLord || "—")}</td></tr>`);
    out.push(panel(ttl("conditional", "Conditional dashas (BPHS ch. 46) — condition checked, not assumed"),
      tbl(["System", "Total", "Condition", "Why", "Starting lord"], cdRows) +
      note("A conditional dasha is traditionally read only when its condition is met; unmet systems are shown for transparency, not applied.")));
  } catch (e) { out.push(panel("Functional nature / dashas", note("Unavailable: " + e.message))); }

  /* ---- 5. Expanded yogas + profession ---- */
  try {
    const yogas = expandedYogas(chart);
    const present = yogas.filter((y) => y.present);
    const yRows = yogas.map((y) => `<tr><td>${esc(y.name)}</td><td>${y.present ? "✓ present" : "—"}</td><td class="note-text">${esc(y.evidence)}</td><td class="note-text">${esc(y.source)}</td></tr>`);
    out.push(panel(ttl("yoga", `Expanded yoga scan — ${present.length} present of ${yogas.length} checked`),
      tbl(["Yoga", "Status", "Evidence", "Source"], yRows)));
    const prof = professionPanel(chart);
    const profLines = (prof.lines || []).map((l) => `<p>${esc(typeof l === "string" ? l : l.text)}</p>`).join("");
    const cand = (prof.navamsaCandidates || []).map((c) => `<tr><td>10th from ${esc(c.from)}</td><td>${esc(c.tenthLord)} → D9 ${esc(c.navamsaSignName)} (${esc(c.navamsaLord)})</td><td>${esc((c.occupations || []).join(", "))}</td></tr>`).join("");
    out.push(panel(ttl("profession", "Profession panel (Brihat Jataka X / Phaladeepika V)"),
      `<p>10th house ${esc(prof.tenthSignName)}, lord ${esc(prof.tenthLord)} in house ${prof.tenthLordHouse}.</p>` +
      (cand ? tbl(["Reference", "10th lord navamsa", "Traditional occupation fields"], [cand]) : "") + profLines +
      note("Traditional indications only — no job or income guarantee.")));
  } catch (e) { out.push(panel("Yogas / profession", note("Unavailable: " + e.message))); }

  /* ---- 6. Gochar vedha/kakshya + double transit + muhurta today ---- */
  try {
    const rows = opts.transitRows || [];
    if (!rows.length) out.push(panel(ttl("vedha","Gochar vedha / double transit / muhurta / kakshya"), note("Loading today's transits… if this note remains, regenerate the chart — these panels need today's gochar and are never silently omitted.")));
    if (rows.length) {
      const vRows = rows.filter((r) => r.name !== "Ketu").map((r) => {
        const house = ((r.sign - moon.sign + 12) % 12) + 1;
        const v = gocharVedha(r.name, house);
        const verdict = v.favourable ? `Favourable — obstructed only from ${v.vedhaHouse}th` : "Not favourable";
        return `<tr><td>${esc(r.name)}</td><td>${esc(SIGNS[r.sign])} ${deg(r.degree ?? 0)}</td><td class="num">${house}</td><td>${esc(verdict)}</td><td class="note-text">${esc(v.note || "")}</td></tr>`;
      });
      out.push(panel(ttl("vedha", "Gochar vedha today (Phaladeepika 26)"),
        tbl(["Transit graha", "Sign", "House from Moon", "Vedha verdict", "Note"], vRows)));
      const jup = rows.find((r) => r.name === "Jupiter"), sat = rows.find((r) => r.name === "Saturn");
      if (jup && sat) {
        const nowY = new Date().getFullYear() + (new Date().getMonth()) / 12;
        const ingress = (row, yearsPerSign) => {
          const list = []; let sign = row.sign; let start = nowY - (row.degree / 30) * yearsPerSign;
          for (let i = 0; i < 6; i++) { list.push({ sign, start, end: start + yearsPerSign }); sign = (sign + 1) % 12; start += yearsPerSign; }
          return list;
        };
        const dt = doubleTransitWindows({
          lagnaSign: chart.lagna.sign,
          jupiterIngress: ingress(jup, 11.86 / 12), // ~0.99y/sign mean motion
          saturnIngress: ingress(sat, 29.45 / 12),
          dashaPeriods: enrichDasha(opts.dashaPeriods || [], chart),
        });
        const wRows = (dt.windows || []).filter((w)=>w.end>nowY).slice(0, 12).map((w) => `<tr><td>${esc(w.target)}</td><td class="note-text">${esc(w.classification)}</td><td>${w.start.toFixed(1)} – ${w.end.toFixed(1)}</td></tr>`);
        out.push(panel(ttl("doubleTransit", "Double-transit windows — Jupiter + Saturn joint activation (K.N. Rao school, modern)"),
          note("Approximate windows from mean motion, not exact ingress dates. A window is when both slow grahas traditionally activate the same house; it is a timing indication, not a dated prediction.") +
          (wRows.length ? tbl(["Target", "Classification", "Approx. window (year)"], wRows) : note("No joint-activation window in the scanned period."))));
      }
      const moonRow = rows.find((r) => r.name === "Moon");
      if (moonRow) {
        const nakIdx = Math.floor((((moonRow.abs % 360) + 360) % 360) / (360 / 27));
        const mRows = MUHURTA_ACTIVITY_NAMES.map((a) => {
          const m = muhurtaActivity({ nakshatraIdx: nakIdx }, a);
          return `<tr><td>${esc(a)}</td><td>${esc(m.verdict)}</td><td class="note-text">${esc((m.reasons || []).map((r) => r.text).join(" "))}</td></tr>`;
        });
        out.push(panel(ttl("muhurta", "Muhurta activity check — today's Moon nakshatra (Muhurta Chintamani)"),
          tbl(["Activity", "Verdict", "Reason"], mRows) +
          note("Filter verdict only for today's nakshatra; a full muhurta also checks tithi, vara, lagna and personal tara/chandra bala.")));
      }
    }
    if (adv?.ashtakavarga?.bav && rows.length) {
      // Kakshya is a transit concept: feed today's transit positions,
      // graded against the natal BAV/prastara of the transiting graha.
      const ORDER = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
      const kRows = ORDER.map((name) => rows.find((r) => r.name === name)).filter(Boolean).map((r) => {
        const i = ORDER.indexOf(r.name);
        const k = kakshyaBindu({ transitGraha: r.name, degree: r.degree, sign: r.sign, bavRow: adv.ashtakavarga.bav[i], prastaraForGraha: adv.ashtakavargaDetail?.prastara?.[i] });
        const support = k.lit === true ? "Bindu-lit" : k.lit === false ? "Not lit" : "Undetermined";
        return `<tr><td>${esc(r.name)}</td><td>${esc(SIGNS[r.sign])} ${deg(r.degree)}</td><td>${esc(k.kakshyaLord)}</td><td>${esc(support)}${k.bavGrade ? " · " + esc(k.bavGrade) : ""}</td><td class="note-text">${esc(k.note || "")}</td></tr>`;
      });
      out.push(panel(ttl("kakshya", "Kakshya bindu — transit support by 3°45′ division (Jataka Parijata X)"),
        tbl(["Transit graha", "Transit position today", "Kakshya lord", "Bindu support", "Note"], kRows)));
    }
  } catch (e) { out.push(panel("Gochar / muhurta", note("Unavailable: " + e.message))); }

  /* ---- 7. Modern remedies ---- */
  try {
    const weakest = opts.weakestGraha || "Moon";
    const rem = modernRemedies({ weakestGraha: weakest, dashaLord: opts.dashaLord }, "work");
    const lines = (rem.lines || []).map((l) => `<p><strong>${esc(l.label)}:</strong> ${esc(l.text)}</p>`).join("");
    out.push(panel(ttl("remedies", `Upay — logical, practical, modern (for ${esc(weakest)})`),
      lines + note(rem.disclaimer || "Practical habits first; gemstones only rarely and with caution — BPHS ch. 84 does not prescribe gem wearing. No fear-selling.") +
      `<p class="note-text">Situations covered: ${SITUATIONS.join(" · ")}</p>`));
  } catch (e) { out.push(panel("Upay", note("Unavailable: " + e.message))); }

  /* ---- 8. Combined complete analysis ---- */
  try {
    const fn = functionalNature(chart.lagna.sign);
    const yk = fn.grahas.filter((g) => g.flags.yogakaraka).map((g) => g.name);
    const comb = combinedAnalysis({
      parashara: { grahas: yk, lines: [`Lagna ${SIGNS[chart.lagna.sign]}, Moon ${moon.signName}; yogakaraka: ${yk.join(", ") || "none"}.`] },
      nadi: { grahas: yk, lines: ["BNN karaka links and Chandra Kala amsa shown above (labelled modern revival / scheme-declared)."] },
      axis: { grahas: ["Rahu", "Ketu"], lines: [`Rahu–Ketu axis ${rahuKetuAxis(chart).axis}.`] },
      nakshatra: { grahas: [moon.nakshatra?.lord].filter(Boolean), lines: [`Moon in ${moon.nakshatra?.name} pada ${moon.nakshatra?.pada}.`] },
    });
    const secs = (comb.sections || []).map((s) => `<p><strong>${esc(s.title || s.name)}:</strong> ${esc((s.lines || []).join(" "))}</p>`).join("");
    const conv = (comb.convergence || []).map((c) => `<p>◆ ${esc(c.note || JSON.stringify(c))}</p>`).join("");
    out.push(panel(ttl("combined", "Sampoorna Vishleshan — combined complete analysis"),
      secs + conv + note(comb.disclaimer || "Methods are shown side by side with their labels; convergence is noted only where two or more methods point to the same graha. No accuracy percentage is claimed.")));
  } catch (e) { out.push(panel("Combined analysis", note("Unavailable: " + e.message))); }

  const DISC={hi:"नोट: पैनल शीर्षक हिन्दी में हैं; विस्तृत विवरण अभी अंग्रेज़ी में है।",mr:"टीप: पॅनेल शीर्षके मराठीत आहेत; तपशीलवार मजकूर सध्या इंग्रजीत आहे.",ta:"குறிப்பு: பலகைத் தலைப்புகள் தமிழில் உள்ளன; விரிவான உரை இப்போது ஆங்கிலத்தில் உள்ளது."};
  const disc = DISC[opts.lang] ? `<p class="note-text" lang="${opts.lang}">${DISC[opts.lang]}</p>` : "";
  const titles=[...out.join("").matchAll(/id="(deep-panel-\d+)"[^>]*><summary[^>]*><h3[^>]*>([^<]+)</g)];
  const index = titles.length?`<nav class="deep-index" aria-label="Complete analysis index"><strong>Index:</strong> ${titles.map(m=>`<a href="#${m[1]}">${esc(m[2].split(" (")[0])}</a>`).join(" · ")}</nav>`:"";
  return disc+index+out.join("");
}

/* Vastu interactive block: selects per room, evaluated on-device. */
const VASTU_L={en:{intro:"Optional: tell us where each room sits (direction from the centre of the home). Checked on this device only; no score, no demolition or product advice — usage rearrangement suggestions only, each rule labelled classical-theme or modern convention.",notset:"— not set —",btn:"Check Vastu",empty:"Please choose the direction of at least one room first.",fail:"Vastu check failed: "},
hi:{intro:"वैकल्पिक: बताएं प्रत्येक कमरा कहाँ है (घर के केंद्र से दिशा)। केवल इस डिवाइस पर जाँच; कोई स्कोर या तोड़-फोड़ सलाह नहीं।",notset:"— नहीं चुना —",btn:"वास्तु जाँचें",empty:"पहले कम से कम एक कमरे की दिशा चुनें।",fail:"वास्तु जाँच विफल: "},
mr:{intro:"ऐच्छिक: प्रत्येक खोली कुठे आहे ते सांगा (घराच्या केंद्रापासून दिशा). फक्त या डिव्हाइसवर तपासणी; गुण किंवा पाडापाडीचा सल्ला नाही.",notset:"— निवडले नाही —",btn:"वास्तू तपासा",empty:"आधी किमान एका खोलीची दिशा निवडा.",fail:"वास्तू तपासणी अयशस्वी: "},
ta:{intro:"விருப்பம்: ஒவ்வொரு அறையும் எங்குள்ளது என்று கூறுங்கள் (வீட்டின் மையத்திலிருந்து திசை). இந்த சாதனத்தில் மட்டும் சோதனை; மதிப்பெண் அல்லது இடிப்பு ஆலோசனை இல்லை.",notset:"— தேர்வு செய்யவில்லை —",btn:"வாஸ்து சோதிக்கவும்",empty:"முதலில் குறைந்தது ஒரு அறையின் திசையைத் தேர்ந்தெடுக்கவும்.",fail:"வாஸ்து சோதனை தோல்வி: "}};
export function vastuFormHtml(lang="en") { const L=VASTU_L[lang]||VASTU_L.en;
  const dirs = DIRECTIONS.map((d) => `<option value="${esc(d.code || d)}">${esc(d.name || d.code || d)}</option>`).join("");
  const rooms = VASTU_RULES.map((r) =>
    `<label class="field"><span class="field-label">${esc(r.label || r.room)}</span><select data-vastu-room="${esc(r.room)}"><option value="">${L.notset}</option>${dirs}</select></label>`).join("");
  return `<p class="note-text">${L.intro}</p>
    <div class="form-row">${rooms}</div>
    <div class="kv-actions"><button class="btn-primary" type="button" id="vastuBtn">${L.btn}</button></div>
    <div id="vastuResult"></div>`;
}

export function bindVastu(root, lang="en") { const L=VASTU_L[lang]||VASTU_L.en;
  const btn = root.querySelector("#vastuBtn");
  if (!btn) return;
  btn.onclick = () => {
    const rooms = {};
    root.querySelectorAll("[data-vastu-room]").forEach((s) => { if (s.value) rooms[s.dataset.vastuRoom] = s.value; });
    const host = root.querySelector("#vastuResult");
    if (!Object.keys(rooms).length) { host.innerHTML = note(L.empty); return; }
    try {
      const res = evaluateVastu({ rooms });
      const rows = res.rooms.map((r) => `<tr><td>${esc(r.label || r.room)}</td><td>${esc(r.zone)}</td><td>${esc(r.verdict)}</td><td class="note-text">${esc(r.reason || "")} ${esc(r.suggestion || "")}</td><td class="note-text">${esc(r.source || "")} (${esc(r.sourceKind || "")})</td></tr>`);
      host.innerHTML = tbl(["Room", "Zone", "Verdict", "Reason / suggestion", "Source"], rows) +
        (res.notes || []).map(note).join("");
    } catch (e) { host.innerHTML = note(L.fail + e.message); }
  };
}

export function dashakootaHtml(dk) {
  const rows = dk.poruthams.map((p) => `<tr><td>${esc(p.name)}${p.chief ? " ★" : ""}</td><td>${esc(p.status)}</td><td class="note-text">${esc(p.evidence)}</td></tr>`);
  return `<p class="note-text">South Indian Dashakoota (10 porutham, Kalaprakasika XIII) — shown beside Ashtakoota, with no invented total score. ★ = chief porutham in the tradition.</p>` +
    tbl(["Porutham", "Status", "Evidence"], rows) +
    (dk.note ? note(dk.note) : "");
}
