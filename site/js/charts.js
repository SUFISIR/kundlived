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

function planetText(x, y, items, fontSize = 11.5) {
  if (!items.length) return "";
  const lines = [];
  for (let i = 0; i < items.length; i += 2) lines.push(items.slice(i, i + 2).join(" "));
  const startY = y - ((lines.length - 1) * 6.5);
  return `<text x="${x}" y="${startY}" text-anchor="middle" font-size="${fontSize}" font-weight="700" fill="var(--moon)">` +
    lines.map((line, idx) => `<tspan x="${x}" dy="${idx === 0 ? 0 : 13.5}">${line}</tspan>`).join("") +
    `</text>`;
}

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
  let svg = `<rect x="2" y="2" width="356" height="356" fill="none" stroke="var(--line-strong)" stroke-width="1.5"/>`;
  for (let h = 1; h <= 12; h++) {
    const sign = mod12(data.lagnaSign + h - 1);
    const fill = h === 1 ? "rgba(255,184,28,0.16)" : "transparent";
    svg += `<polygon class="house-zone" data-house="${h}" points="${NORTH_POLYS[h]}" fill="${fill}" stroke="var(--line)" stroke-width="1.2"/>`;
    const [cx, cy] = NORTH_CENTERS[h];
    svg += `<text x="${cx}" y="${cy - 14}" text-anchor="middle" font-size="11" fill="var(--mist)">${sign + 1}</text>`;
    svg += planetText(cx, cy + 4, data.occupants[sign] || []);
    if (data.bindus) svg += `<text x="${cx}" y="${cy + 26}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--emerald)">${data.bindus[sign]}</text>`;
  }
  svg += `<text x="180" y="184" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1" fill="var(--marigold)">${data.label}</text>`;
  return svg;
}

/* ---------------- South Indian (fixed-sign grid) ---------------- */
const SOUTH_COORDS = {
  11: [0, 0], 0: [1, 0], 1: [2, 0], 2: [3, 0],
  10: [0, 1], 3: [3, 1],
  9: [0, 2], 4: [3, 2],
  8: [0, 3], 7: [1, 3], 6: [2, 3], 5: [3, 3],
};

export function renderSouth(data) {
  const cell = 89;
  let svg = `<rect x="2" y="2" width="356" height="356" fill="none" stroke="var(--line-strong)" stroke-width="1.5"/>`;
  for (let s = 0; s < 12; s++) {
    const [col, row] = SOUTH_COORDS[s];
    const x = 2 + col * cell, y = 2 + row * cell;
    const house = houseOf(data.lagnaSign, s);
    const isAsc = s === data.lagnaSign;
    const fill = isAsc ? "rgba(255,184,28,0.16)" : "transparent";
    svg += `<rect class="house-zone" data-house="${house}" x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${fill}" stroke="var(--line)" stroke-width="1.2"/>`;
    if (isAsc) svg += `<line x1="${x}" y1="${y + 18}" x2="${x + 18}" y2="${y}" stroke="var(--marigold)" stroke-width="1.5"/>`;
    svg += `<text x="${x + 7}" y="${y + 14}" font-size="10" fill="var(--mist)">${SIGN_SHORT[s]}</text>`;
    svg += `<text x="${x + cell - 7}" y="${y + 14}" text-anchor="end" font-size="9.5" fill="var(--mist)">H${house}</text>`;
    svg += planetText(x + cell / 2, y + 46, data.occupants[s] || [], 11);
    if (data.bindus) svg += `<text x="${x + cell - 7}" y="${y + cell - 7}" text-anchor="end" font-size="10.5" font-weight="700" fill="var(--emerald)">${data.bindus[s]}</text>`;
  }
  svg += `<text x="180" y="176" text-anchor="middle" font-size="14" font-family="var(--display)" fill="var(--moon)">${data.label} · South Indian</text>`;
  svg += `<text x="180" y="194" text-anchor="middle" font-size="10.5" fill="var(--mist)">Lagna: ${SIGNS[data.lagnaSign]}</text>`;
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
  <line x1="120" y1="2" x2="120" y2="358" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="240" y1="2" x2="240" y2="358" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="2" y1="120" x2="358" y2="120" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="2" y1="240" x2="358" y2="240" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="2" y1="2" x2="120" y2="120" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="358" y1="2" x2="240" y2="120" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="2" y1="358" x2="120" y2="240" stroke="var(--line)" stroke-width="1.2"/>
  <line x1="358" y1="358" x2="240" y2="240" stroke="var(--line)" stroke-width="1.2"/>`;

export function renderEast(data) {
  let svg = `<rect x="2" y="2" width="356" height="356" fill="none" stroke="var(--line-strong)" stroke-width="1.5"/>`;
  for (const c of EAST_CELLS) {
    const house = houseOf(data.lagnaSign, c.s);
    const isAsc = c.s === data.lagnaSign;
    const fill = isAsc ? "rgba(255,184,28,0.16)" : "transparent";
    svg += `<polygon class="house-zone" data-house="${house}" points="${c.poly}" fill="${fill}" stroke="none"/>`;
  }
  svg += EAST_LINES;
  for (const c of EAST_CELLS) {
    const isAsc = c.s === data.lagnaSign;
    svg += `<text x="${c.cx}" y="${c.cy - 12}" text-anchor="middle" font-size="9.5" fill="${isAsc ? "var(--marigold)" : "var(--mist)"}">${SIGN_SHORT[c.s]}</text>`;
    svg += planetText(c.cx, c.cy + 4, data.occupants[c.s] || [], 10.5);
    if (data.bindus) svg += `<text x="${c.cx}" y="${c.cy + 20}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--emerald)">${data.bindus[c.s]}</text>`;
  }
  svg += `<text x="180" y="176" text-anchor="middle" font-size="13" font-family="var(--display)" fill="var(--moon)">${data.label} · East</text>`;
  svg += `<text x="180" y="193" text-anchor="middle" font-size="10" fill="var(--mist)">${SIGNS[data.lagnaSign]}</text>`;
  return svg;
}

export function renderChartSvg(style, data) {
  const inner = style === "south" ? renderSouth(data) : style === "east" ? renderEast(data) : renderNorth(data);
  return `<svg class="chart-svg" viewBox="0 0 360 360" role="img" aria-label="${data.label} chart (${style} Indian style)">${inner}</svg>`;
}
