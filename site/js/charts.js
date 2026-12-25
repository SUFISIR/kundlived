/**
 * charts.js — SVG chart rendering in the KundliVed v3 design language:
 * North Indian (diamond), South Indian (fixed-sign grid) and East
 * Indian (Maithili/Bengali) layouts, for any divisional chart.
 *
 * Input model (built by app.js from the engine + advanced layer):
 *   { lagnaSign, occupants: Map/Array sign -> [labels], label, sub }
 * Labels are pre-formatted ("Su", "Mo(R)", "As", ...). House zones
 * carry data-house attributes for cross-highlighting with the graha
 * table. Pure string builders — no DOM access.
 */
import { SIGNS, SIGN_SHORT } from "./kundli.js";

const mod12 = (n) => ((n % 12) + 12) % 12;
const houseOf = (lagnaSign, sign) => mod12(sign - lagnaSign) + 1;

function planetText(x, y, items, fontSize = 11.5, cls = "chart-planet") {
  if (!items.length) return "";
  const lines = [];
  for (let i = 0; i < items.length; i += 2) lines.push(items.slice(i, i + 2).join(" "));
  const startY = y - ((lines.length - 1) * 6.5);
  return `<text x="${x}" y="${startY}" text-anchor="middle" font-size="${fontSize}" class="${cls}">` +
    lines.map((line, idx) => `<tspan x="${x}" dy="${idx === 0 ? 0 : 13.5}">${line}</tspan>`).join("") +
    `</text>`;
}

/* Item 13/15 layers: transit labels (distinct class, smaller) and
 * tap-to-inspect targets. Taps are transparent circles over each glyph,
 * focusable, carrying data-abbr/data-sign for app.js to open the detail
 * card. They exist only when data.taps is supplied (main chart). */
function transitText(x, y, items, sign) {
  if (!items || !items.length) return "";
  return planetText(x, y, items, 9, "chart-transit").replace('class="chart-transit"', `class="chart-transit" data-tsign="${sign}"`);
}
function tapTargets(cx, cy, taps) {
  if (!taps || !taps.length) return "";
  return taps.map((t, i) => {
    const x = cx + (i - (taps.length - 1) / 2) * 25;
    return `<circle class="planet-tap" cx="${x}" cy="${cy}" r="16" tabindex="0" role="button" data-abbr="${t.abbr}" data-sign="${t.sign}" aria-label="Inspect ${t.label}"/>`;
  }).join("");
}

/* Batch 2: Drishti (aspect) lines for the tap-to-inspect selection.
 * data.drishti = { abbr, fromSign, targets: [{ house, sign }] } is
 * supplied by app.js (rules live in aspects.js); the renderers only
 * draw. Lines run cell-centre to cell-centre under the glyphs, in a
 * per-graha colour, dashed — visually separate from the green transit
 * overlay glyphs. Target house zones carry the .asp-hl tint. */
const DRISHTI_COLORS = {
  As: "#b3261e", Su: "#d97706", Mo: "#64748b", Ma: "#dc2626", Me: "#059669",
  Ju: "#ca8a04", Ve: "#db2777", Sa: "#4f46e5", Ra: "#7c3aed", Ke: "#92400e",
};
function drishtiLayer(style, data) {
  const d = data.drishti;
  if (!d || !d.targets || !d.targets.length) return "";
  const center = (s) => style === "south" ? southCenter(s)
    : style === "east" ? [EAST_CELLS[s].cx, EAST_CELLS[s].cy]
    : NORTH_CENTERS[houseOf(data.lagnaSign, s)];
  const [x1, y1] = center(d.fromSign);
  const col = DRISHTI_COLORS[d.abbr] || "#b3261e";
  return `<g class="drishti-layer" data-abbr="${d.abbr}">` + d.targets.map((t) => {
    const [x2, y2] = center(t.sign);
    return `<line class="drishti-line" data-from-sign="${d.fromSign}" data-to-sign="${t.sign}" data-to-house="${t.house}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:${col}"/><circle class="drishti-dot" cx="${x2}" cy="${y2}" r="3.2" style="fill:${col}"/>`;
  }).join("") + "</g>";
}
const aspHl = (data, house) =>
  data.drishti && data.drishti.targets.some((t) => t.house === house) ? " asp-hl" : "";

/* ---------------- North Indian (diamond, house-fixed) ---------------- */
const NORTH_CENTERS = [
  null,
  [180, 82], [90, 38], [38, 90], [82, 180],
  [38, 270], [90, 322], [180, 278], [270, 322],
  [322, 270], [278, 180], [322, 90], [270, 38],
];
const NORTH_POLYS = [
  null,
  "180,2 269,91 180,180 91,91",
  "2,2 180,2 91,91",
  "2,2 91,91 2,180",
  "2,180 91,91 180,180 91,269",
  "2,180 91,269 2,358",
  "2,358 91,269 180,358",
  "180,180 269,269 180,358 91,269",
  "180,358 269,269 358,358",
  "269,269 358,180 358,358",
  "180,180 269,91 358,180 269,269",
  "269,91 358,2 358,180",
  "180,2 358,2 269,91",
];

export function renderNorth(data) {
  let svg = `<rect x="2" y="2" width="356" height="356" class="chart-line" stroke-width="1.5"/>`;
  for (let h = 1; h <= 12; h++) {
    svg += `<polygon class="house-zone chart-house${h === 1 ? " asc-house" : ""}${aspHl(data, h)}" data-house="${h}" points="${NORTH_POLYS[h]}" stroke-width="1.2"/>`;
  }
  svg += drishtiLayer("north", data);
  for (let h = 1; h <= 12; h++) {
    const sign = mod12(data.lagnaSign + h - 1);
    const [cx, cy] = NORTH_CENTERS[h];
    svg += `<text x="${cx}" y="${cy - 14}" text-anchor="middle" font-size="11" class="svg-mist">${sign + 1}</text>`;
    svg += planetText(cx, cy + 4, data.occupants[sign] || []);
    svg += transitText(cx, cy + 21, data.transits && data.transits[sign], sign);
    if (data.bindus) svg += `<text x="${cx}" y="${cy + (data.transits ? 35 : 26)}" text-anchor="middle" font-size="9.5" font-weight="700" class="svg-bindu">${data.bindus[sign]}</text>`;
    svg += tapTargets(cx, cy + 4, data.taps && data.taps[sign]);
  }
  svg += `<text x="180" y="184" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1" class="chart-asc">${data.label}</text>`;
  return svg;
}

/* ---------------- South Indian (fixed-sign grid) ---------------- */
const SOUTH_COORDS = {
  11: [0, 0], 0: [1, 0], 1: [2, 0], 2: [3, 0],
  10: [0, 1], 3: [3, 1],
  9: [0, 2], 4: [3, 2],
  8: [0, 3], 7: [1, 3], 6: [2, 3], 5: [3, 3],
};

function southCenter(s) {
  const [col, row] = SOUTH_COORDS[s];
  return [2 + col * 89 + 44.5, 2 + row * 89 + 44.5];
}

export function renderSouth(data) {
  const cell = 89;
  let svg = `<rect x="2" y="2" width="356" height="356" class="chart-line" stroke-width="1.5"/>`;
  for (let s = 0; s < 12; s++) {
    const [col, row] = SOUTH_COORDS[s];
    const x = 2 + col * cell, y = 2 + row * cell;
    const house = houseOf(data.lagnaSign, s);
    const isAsc = s === data.lagnaSign;
    svg += `<rect class="house-zone chart-house${isAsc ? " asc-house" : ""}${aspHl(data, house)}" data-house="${house}" x="${x}" y="${y}" width="${cell}" height="${cell}" stroke-width="1.2"/>`;
    if (isAsc) svg += `<line x1="${x}" y1="${y + 18}" x2="${x + 18}" y2="${y}" style="stroke:var(--chart-asc)" stroke-width="1.5"/>`;
  }
  svg += drishtiLayer("south", data);
  for (let s = 0; s < 12; s++) {
    const [col, row] = SOUTH_COORDS[s];
    const x = 2 + col * cell, y = 2 + row * cell;
    const house = houseOf(data.lagnaSign, s);
    const isAsc = s === data.lagnaSign;
    svg += `<text x="${x + 7}" y="${y + 14}" font-size="10" class="svg-mist">${SIGN_SHORT[s]}</text>`;
    svg += `<text x="${x + cell - 7}" y="${y + 14}" text-anchor="end" font-size="9.5" class="svg-mist">H${house}</text>`;
    svg += planetText(x + cell / 2, y + 46, data.occupants[s] || [], 11);
    svg += transitText(x + cell / 2, y + 66, data.transits && data.transits[s], s);
    svg += tapTargets(x + cell / 2, y + 46, data.taps && data.taps[s]);
    if (data.bindus) svg += `<text x="${x + cell - 7}" y="${y + cell - 7}" text-anchor="end" font-size="10.5" font-weight="700" class="svg-bindu">${data.bindus[s]}</text>`;
  }
  svg += `<text x="180" y="176" text-anchor="middle" font-size="14" font-family="var(--display)" class="svg-title">${data.label} · South Indian</text>`;
  svg += `<text x="180" y="194" text-anchor="middle" font-size="10.5" class="svg-mist">Lagna: ${SIGNS[data.lagnaSign]}</text>`;
  return svg;
}

/* ---------------- East Indian (Maithili/Bengali) ---------------- */
// v3 geometry: fixed sign cells, corners split by diagonals; each cell
// carries its polygon so hover highlighting works there too.
const EAST_CELLS = [
  { s: 0, cx: 180, cy: 56, poly: "120,2 240,2 240,120 120,120" },
  { s: 1, cx: 52, cy: 42, poly: "2,2 120,2 120,120" },
  { s: 2, cx: 36, cy: 86, poly: "2,2 120,120 2,120" },
  { s: 3, cx: 60, cy: 176, poly: "2,120 120,120 120,240 2,240" },
  { s: 4, cx: 36, cy: 274, poly: "2,240 120,240 2,358" },
  { s: 5, cx: 68, cy: 320, poly: "120,240 120,358 2,358" },
  { s: 6, cx: 180, cy: 296, poly: "120,240 240,240 240,358 120,358" },
  { s: 7, cx: 292, cy: 320, poly: "240,240 358,358 240,358" },
  { s: 8, cx: 324, cy: 274, poly: "240,240 358,240 358,358" },
  { s: 9, cx: 300, cy: 176, poly: "240,120 358,120 358,240 240,240" },
  { s: 10, cx: 324, cy: 86, poly: "358,2 358,120 240,120" },
  { s: 11, cx: 292, cy: 42, poly: "240,2 358,2 240,120" },
];
const EAST_LINES = `
  <line x1="120" y1="2" x2="120" y2="358" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="240" y1="2" x2="240" y2="358" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="2" y1="120" x2="358" y2="120" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="2" y1="240" x2="358" y2="240" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="2" y1="2" x2="120" y2="120" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="358" y1="2" x2="240" y2="120" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="2" y1="358" x2="120" y2="240" stroke="var(--chart-line)" stroke-width="1.2"/>
  <line x1="358" y1="358" x2="240" y2="240" stroke="var(--chart-line)" stroke-width="1.2"/>`;

export function renderEast(data) {
  let svg = `<rect x="2" y="2" width="356" height="356" class="chart-line" stroke-width="1.5"/>`;
  for (const c of EAST_CELLS) {
    const house = houseOf(data.lagnaSign, c.s);
    const isAsc = c.s === data.lagnaSign;
    svg += `<polygon class="house-zone chart-house${isAsc ? " asc-house" : ""}${aspHl(data, house)}" data-house="${house}" points="${c.poly}" stroke="none"/>`;
  }
  svg += EAST_LINES;
  svg += drishtiLayer("east", data);
  for (const c of EAST_CELLS) {
    const isAsc = c.s === data.lagnaSign;
    svg += `<text x="${c.cx}" y="${c.cy - 12}" text-anchor="middle" font-size="9.5" class="${isAsc ? "chart-asc" : "svg-mist"}">${SIGN_SHORT[c.s]}</text>`;
    svg += planetText(c.cx, c.cy + 4, data.occupants[c.s] || [], 10.5);
    svg += transitText(c.cx, c.cy + 19, data.transits && data.transits[c.s], c.s);
    svg += tapTargets(c.cx, c.cy + 4, data.taps && data.taps[c.s]);
    if (data.bindus) svg += `<text x="${c.cx}" y="${c.cy + (data.transits ? 31 : 20)}" text-anchor="middle" font-size="9" font-weight="700" class="svg-bindu">${data.bindus[c.s]}</text>`;
  }
  svg += `<text x="180" y="176" text-anchor="middle" font-size="13" font-family="var(--display)" class="svg-title">${data.label} · East</text>`;
  svg += `<text x="180" y="193" text-anchor="middle" font-size="10" class="svg-mist">${SIGNS[data.lagnaSign]}</text>`;
  return svg;
}

/* ---------------- Accessibility summary (Gemini-review fix 8) ----------------
 * Every chart SVG carries a full text summary: the same information the
 * grid shows visually — Lagna, Moon sign, and each graha's sign + house
 * in words — as the svg's aria-label, an in-SVG <desc>, and a
 * visually-hidden sibling span, so screen-reader users get the chart
 * without needing the picture. Occupant labels arrive as abbreviations
 * ("Su", "Mo(R)", "As"); expand them here. */
const ABBR_NAMES = {
  As: "Lagna (Ascendant)", Su: "Sun", Mo: "Moon", Ma: "Mars", Me: "Mercury",
  Ju: "Jupiter", Ve: "Venus", Sa: "Saturn", Ra: "Rahu", Ke: "Ketu",
};
export function chartSummaryText(style, data) {
  const parts = [`${data.label} chart, ${style} Indian style. Lagna (Ascendant) in ${SIGNS[data.lagnaSign]}.`];
  const moonSign = (() => {
    for (let s = 0; s < 12; s++) if ((data.occupants[s] || []).some((l) => l.replace("(R)", "") === "Mo")) return SIGNS[s];
    return null;
  })();
  if (moonSign) parts.push(`Moon sign (Chandra Rashi): ${moonSign}.`);
  const placed = [];
  for (let s = 0; s < 12; s++) {
    for (const raw of data.occupants[s] || []) {
      const retro = raw.includes("(R)");
      const name = ABBR_NAMES[raw.replace("(R)", "")];
      if (!name || raw.replace("(R)", "") === "As") continue;
      placed.push(`${name} in ${SIGNS[s]}, house ${houseOf(data.lagnaSign, s)}${retro ? ", retrograde" : ""}`);
    }
  }
  if (placed.length) parts.push(placed.join("; ") + ".");
  if (data.transits) { const tr=[]; for(let s2=0;s2<12;s2++) for(const raw of data.transits[s2]||[]) tr.push(`${ABBR_NAMES[raw.replace("(R)","")]||raw} transiting ${SIGNS[s2]}`); if(tr.length) parts.push("Live transits: "+tr.join("; ")+"."); }
  if (data.bindus) parts.push("Sarvashtakavarga bindus by sign: "+data.bindus.map((b,s2)=>`${SIGNS[s2]} ${b}`).join(", ")+".");
  return parts.join(" ");
}

export function renderChartSvg(style, data) {
  const inner = style === "south" ? renderSouth(data) : style === "east" ? renderEast(data) : renderNorth(data);
  const summary = chartSummaryText(style, data).replace(/"/g, "&quot;");
  return `<svg class="chart-svg" viewBox="0 0 360 360" role="${data.taps?"group":"img"}" aria-label="${summary}"><desc>${summary}</desc>${inner}</svg>` +
    `<span class="sr-only chart-summary">${summary}</span>`;
}
