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
import { expandedYogas, professionPanel, muhurtaActivity, MUHURTA_ACTIVITY_NAMES } from "./phase2b.js";
import { SIGNS } from "./kundli.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tbl = (head, rows) => `<div class="table-scroll"><table class="kv-table"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const note = (t) => `<p class="note-text">${esc(t)}</p>`;
const panel = (title, body) => `<div class="panel-head" style="margin-top:1.2rem"><h3>${esc(title)}</h3></div>${body}`;

export function renderDeepPanels(chart, adv, opts = {}) {
  const birthYear = opts.birthYear || null;
  const moon = chart.grahas.find((g) => g.name === "Moon");
  const out = [];

  /* ---- 1. Nadi deep ---- */
  try {
    const bnn = bnnDeepReading(chart, { birthYear });
    const karakaRows = bnn.karakas.map((k) => {
      const links = [...(k.links.trinal159 || []), ...(k.links.adjacent212 || []), ...(k.links.seventh || [])]
        .map((l) => `${l.graha} (${l.directionFamily || l.relation})`).join(", ") || "—";
      return `<tr><td><strong>${esc(k.graha)}</strong></td><td>${esc(k.topicLabel)}</td><td>${esc(k.signName)} ${k.degree.toFixed(1)}°</td><td>${esc(links)}</td></tr>`;
    });
    const lines = bnn.karakas.flatMap((k) => k.lines || []).map((l) => `<p>${esc(l)}</p>`).join("") + note(bnn.transitNote || "") + note(bnn.evidenceNote || "");
    const amsa = nadiAmsaTable(chart);
    const amsaRows = amsa.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.signName)} ${r.degreeInSign.toFixed(2)}°</td><td class="num">${r.equal.amsaNumber}</td><td class="num">${r.unequal ? r.unequal.amsaNumber : "—"}</td><td>${r.equal.boundaryDistanceArcmin < 2 ? "⚠ near edge (" + r.equal.boundaryDistanceArcmin.toFixed(1) + "′)" : r.equal.boundaryDistanceArcmin.toFixed(1) + "′ from edge"}</td></tr>`);
    const guide = PALM_LEAF_GUIDE;
    out.push(panel("Nadi — Bhrigu Nandi deep reading + Chandra Kala amsa",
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
    out.push(panel(`Rahu–Ketu axis ${ax.axis} (tradition / modern, labelled)`,
      `<p>Rahu in ${esc(ax.rahu.signName)} (house ${ax.rahu.house}, ${esc(ax.rahu.nakshatra.name)} pada ${ax.rahu.nakshatra.pada}), dispositor ${esc(ax.rahu.dispositor.name)} in house ${ax.rahu.dispositor.house}. Ketu in ${esc(ax.ketu.signName)} (house ${ax.ketu.house}, ${esc(ax.ketu.nakshatra.name)} pada ${ax.ketu.nakshatra.pada}), dispositor ${esc(ax.ketu.dispositor.name)} in house ${ax.ketu.dispositor.house}.</p>` + interp +
      note("The 12 axis placements are read as tradition/modern synthesis, labelled as such. Kaal Sarp is a later construct and is not computed or used to frighten here.")));
    const nk = nakshatraDeep(chart);
    const nkRows = nk.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.nakshatra.name)} p${r.nakshatra.pada}</td><td>${esc(r.nakshatra.padaNavamsaSignName)}</td><td>${esc(r.vimshottari.lord)} (${r.vimshottari.years}y)</td><td>${esc(r.taraFromMoon.name)} — ${esc(r.taraFromMoon.quality)}</td><td>${r.gandanta.flag ? "⚠ Gandanta zone" : "—"}</td></tr>`);
    out.push(panel("Nakshatra deep — pada, Tara Bala, Gandanta",
      note("Pada = navamsa bridge; Tara Bala from Muhurta Chintamani 4.11–13. The reel phrase “12H→12C” has no classical source found and is not claimed here.") +
      tbl(["Point", "Nakshatra", "Pada-navamsa", "Vimshottari lord", "Tara from Moon", "Gandanta"], nkRows)));
  } catch (e) { out.push(panel("Rahu–Ketu / Nakshatra", note("Unavailable: " + e.message))); }

  /* ---- 3. 16-chart summary ---- */
  try {
    const s16 = shodashavargaSummary(chart, adv);
    const rows = (s16.vargas || s16.rows || []).map((v) => `<tr><td><strong>D${v.factor}</strong> ${esc(v.name || "")}</td><td>${esc(v.purpose || "")}</td><td>${esc(v.lagnaSignName || SIGNS[v.lagnaSign] || "")}</td><td>${esc(Object.entries(v.grahas||{}).filter(([,g])=>g.vargottama).map(([n])=>n).join(", ") || "—")}</td><td>${esc(v.boundaryNote || v.sensitivity || "")}</td></tr>`);
    out.push(panel("Shodashavarga — all 16 charts in one place (BPHS ch. 6–7)",
      note(s16.boundaryNote || "Higher vargas flip on small birth-time errors; treat D40/D45/D60 as time-sensitive.") +
      tbl(["Varga", "Classical purpose", "Lagna sign", "Vargottama grahas", "Sensitivity"], rows)));
  } catch (e) { out.push(panel("16 charts", note("Unavailable: " + e.message))); }

  /* ---- 4. Functional nature + conditional dashas ---- */
  try {
    const fn = functionalNature(chart.lagna.sign);
    const rows = fn.grahas.map((g) => `<tr><td><strong>${esc(g.name)}</strong></td><td>${esc(g.class)}</td><td>${g.flags.yogakaraka ? "Yogakaraka " : ""}${g.flags.maraka ? "Maraka " : ""}${g.flags.badhaka ? "Badhaka" : ""}</td><td class="note-text">${esc(g.reasons.join(" "))}</td></tr>`);
    out.push(panel(`Functional nature for ${fn.lagna} Lagna (Laghu Parashari / BPHS 34)`,
      tbl(["Graha", "Nature", "Flags", "Reason (rule)"], rows)));
    const cd = conditionalDashas(chart, moon.abs);
    const cdRows = cd.systems.map((s) => `<tr><td><strong>${esc(s.name)}</strong> (${esc(s.verse)})</td><td class="num">${s.totalYears}y</td><td>${esc(s.condition.status)}</td><td class="note-text">${esc(s.condition.reason)}</td><td>${esc(s.seed?.startingLord || "—")}</td></tr>`);
    out.push(panel("Conditional dashas (BPHS ch. 46) — condition checked, not assumed",
      tbl(["System", "Total", "Condition", "Why", "Starting lord"], cdRows) +
      note("A conditional dasha is traditionally read only when its condition is met; unmet systems are shown for transparency, not applied.")));
  } catch (e) { out.push(panel("Functional nature / dashas", note("Unavailable: " + e.message))); }

  /* ---- 5. Expanded yogas + profession ---- */
  try {
    const yogas = expandedYogas(chart);
    const present = yogas.filter((y) => y.present);
    const yRows = yogas.map((y) => `<tr><td>${esc(y.name)}</td><td>${y.present ? "✓ present" : "—"}</td><td class="note-text">${esc(y.evidence)}</td><td class="note-text">${esc(y.source)}</td></tr>`);
    out.push(panel(`Expanded yoga scan — ${present.length} present of ${yogas.length} checked`,
      tbl(["Yoga", "Status", "Evidence", "Source"], yRows)));
    const prof = professionPanel(chart);
    const profLines = (prof.lines || []).map((l) => `<p>${esc(typeof l === "string" ? l : l.text)}</p>`).join("");
    const cand = (prof.navamsaCandidates || []).map((c) => `<tr><td>10th from ${esc(c.from)}</td><td>${esc(c.tenthLord)} → D9 ${esc(c.navamsaSignName)} (${esc(c.navamsaLord)})</td><td>${esc((c.occupations || []).join(", "))}</td></tr>`).join("");
    out.push(panel("Profession panel (Brihat Jataka X / Phaladeepika V)",
      `<p>10th house ${esc(prof.tenthSignName)}, lord ${esc(prof.tenthLord)} in house ${prof.tenthLordHouse}.</p>` +
      (cand ? tbl(["Reference", "10th lord navamsa", "Traditional occupation fields"], [cand]) : "") + profLines +
      note("Traditional indications only — no job or income guarantee.")));
  } catch (e) { out.push(panel("Yogas / profession", note("Unavailable: " + e.message))); }

  /* ---- 6. Gochar vedha/kakshya + double transit + muhurta today ---- */
  try {
    const rows = opts.transitRows || [];
    if (rows.length) {
      const vRows = rows.filter((r) => r.name !== "Ketu").map((r) => {
        const house = ((r.sign - moon.sign + 12) % 12) + 1;
        const v = gocharVedha(r.name, house);
        return `<tr><td>${esc(r.name)}</td><td>${esc(SIGNS[r.sign])}</td><td class="num">${house}</td><td>${esc(v.verdict || v.status || "")}</td><td class="note-text">${esc(v.note || v.reason || "")}</td></tr>`;
      });
      out.push(panel("Gochar vedha today (Phaladeepika 26)",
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
          jupiterIngress: ingress(jup, 11.86 / 12 * 12 / 12 * 0.99 + 0.0), // ~0.99y/sign mean
          saturnIngress: ingress(sat, 29.45 / 12),
        });
        const wRows = (dt.windows || []).filter((w)=>w.end>nowY).slice(0, 12).map((w) => `<tr><td>${esc(w.target)}</td><td class="note-text">${esc(w.classification)}</td><td>${w.start.toFixed(1)} – ${w.end.toFixed(1)}</td></tr>`);
        out.push(panel("Double-transit windows — Jupiter + Saturn joint activation (K.N. Rao school, modern)",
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
        out.push(panel("Muhurta activity check — today's Moon nakshatra (Muhurta Chintamani)",
          tbl(["Activity", "Verdict", "Reason"], mRows) +
          note("Filter verdict only for today's nakshatra; a full muhurta also checks tithi, vara, lagna and personal tara/chandra bala.")));
      }
    }
    if (adv?.ashtakavarga?.bav) {
      const kRows = chart.grahas.slice(0, 7).map((g, i) => {
        const k = kakshyaBindu({ transitGraha: g.name, degree: g.degree, sign: g.sign, bavRow: adv.ashtakavarga.bav[i], prastaraForGraha: adv.ashtakavargaDetail?.prastara?.[i] });
        return `<tr><td>${esc(g.name)}</td><td>${esc(g.signName)} ${g.degree.toFixed(1)}°</td><td>${esc(k.kakshyaLord || k.lord || "")}</td><td>${esc(k.verdict || k.status || "")}</td></tr>`;
      });
      out.push(panel("Kakshya bindu — transit support by 3°45′ division (Jataka Parijata X)",
        tbl(["Graha", "Natal position", "Kakshya lord", "Bindu support"], kRows)));
    }
  } catch (e) { out.push(panel("Gochar / muhurta", note("Unavailable: " + e.message))); }

  /* ---- 7. Modern remedies ---- */
  try {
    const weakest = opts.weakestGraha || "Moon";
    const rem = modernRemedies({ weakestGraha: weakest, dashaLord: opts.dashaLord }, "work");
    const lines = (rem.lines || []).map((l) => `<p><strong>${esc(l.label)}:</strong> ${esc(l.text)}</p>`).join("");
    out.push(panel(`Upay — logical, practical, modern (for ${esc(weakest)})`,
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
    out.push(panel("Sampoorna Vishleshan — combined complete analysis",
      secs + conv + note(comb.disclaimer || "Methods are shown side by side with their labels; convergence is noted only where two or more methods point to the same graha. No accuracy percentage is claimed.")));
  } catch (e) { out.push(panel("Combined analysis", note("Unavailable: " + e.message))); }

  return out.join("");
}

/* Vastu interactive block: selects per room, evaluated on-device. */
export function vastuFormHtml() {
  const dirs = DIRECTIONS.map((d) => `<option value="${esc(d.code || d)}">${esc(d.name || d.code || d)}</option>`).join("");
  const rooms = VASTU_RULES.map((r) =>
    `<label class="field"><span class="field-label">${esc(r.label || r.room)}</span><select data-vastu-room="${esc(r.room)}"><option value="">— not set —</option>${dirs}</select></label>`).join("");
  return `<p class="note-text">Optional: tell us where each room sits (direction from the centre of the home). Checked on this device only; no score, no demolition or product advice — usage rearrangement suggestions only, each rule labelled classical-theme or modern convention.</p>
    <div class="form-row">${rooms}</div>
    <div class="kv-actions"><button class="btn-primary" type="button" id="vastuBtn">Check Vastu</button></div>
    <div id="vastuResult"></div>`;
}

export function bindVastu(root) {
  const btn = root.querySelector("#vastuBtn");
  if (!btn) return;
  btn.onclick = () => {
    const rooms = {};
    root.querySelectorAll("[data-vastu-room]").forEach((s) => { if (s.value) rooms[s.dataset.vastuRoom] = s.value; });
    const host = root.querySelector("#vastuResult");
    if (!Object.keys(rooms).length) { host.innerHTML = note("Pehle kamron ki disha chunein."); return; }
    try {
      const res = evaluateVastu({ rooms });
      const rows = res.rooms.map((r) => `<tr><td>${esc(r.label || r.room)}</td><td>${esc(r.zone)}</td><td>${esc(r.verdict)}</td><td class="note-text">${esc(r.reason || "")} ${esc(r.suggestion || "")}</td><td class="note-text">${esc(r.source || "")} (${esc(r.sourceKind || "")})</td></tr>`);
      host.innerHTML = tbl(["Room", "Zone", "Verdict", "Reason / suggestion", "Source"], rows) +
        (res.notes || []).map(note).join("");
    } catch (e) { host.innerHTML = note("Vastu check failed: " + e.message); }
  };
}

export function dashakootaHtml(dk) {
  const rows = dk.poruthams.map((p) => `<tr><td>${esc(p.name)}${p.chief ? " ★" : ""}</td><td>${esc(p.status)}</td><td class="note-text">${esc(p.evidence)}</td></tr>`);
  return `<p class="note-text">South Indian Dashakoota (10 porutham, Kalaprakasika XIII) — shown beside Ashtakoota, with no invented total score. ★ = chief porutham in the tradition.</p>` +
    tbl(["Porutham", "Status", "Evidence"], rows) +
    (dk.note ? note(dk.note) : "");
}
