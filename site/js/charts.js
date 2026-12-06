/**
 * charts.js — SVG chart rendering (North Indian diamond + South Indian
 * fixed-sign grid), for D1 (Rasi) and D9 (Navamsa).
 *
 * Pure string builders: given a computed chart object (see kundli.js)
 * and a varga ("d1" | "d9"), return an SVG markup string.
 */
import { SIGNS } from "./kundli.js";

/** Map: sign index -> [abbr, ...] occupants, Lagna first in its sign. */
function occupantsBySign(chart, varga) {
  const map = Array.from({ length: 12 }, () => []);
  const lagnaSign = varga === "d9" ? chart.lagna.d9Sign : chart.lagna.sign;
  map[lagnaSign].push("As");
  for (const g of chart.grahas) {
    const s = varga === "d9" ? g.d9Sign : g.sign;
    map[s].push(g.abbr);
  }
  return map;
}

/** Wrap abbreviations into lines of at most 3. */
function wrapAbbrs(abbrs) {
  const lines = [];
  for (let i = 0; i < abbrs.length; i += 3) lines.push(abbrs.slice(i, i + 3).join(" "));
  return lines;
}

function textBlock(lines, cx, cy, { size = 12, lineHeight = 14, fill = "#111" } = {}) {
  const startY = cy - ((lines.length - 1) * lineHeight) / 2;
  return lines
    .map(
      (ln, i) =>
        `<text x="${cx}" y="${startY + i * lineHeight}" text-anchor="middle" dominant-baseline="middle" font-size="${size}" fill="${fill}">${ln}</text>`,
    )
    .join("");
}

/* ------------------------------------------------------------------ */
/* North Indian (diamond) chart                                        */
/* ------------------------------------------------------------------ */

// Fixed house cells of the North Indian layout: polygon + label centre.
const NORTH_CELLS = [
  { poly: "200,0 300,100 200,200 100,100", c: [200, 96] }, // H1
  { poly: "0,0 200,0 100,100", c: [100, 30] }, // H2
  { poly: "0,0 100,100 0,200", c: [30, 100] }, // H3
  { poly: "0,200 100,100 200,200 100,300", c: [96, 200] }, // H4
  { poly: "0,200 100,300 0,400", c: [30, 300] }, // H5
  { poly: "0,400 100,300 200,400", c: [100, 370] }, // H6
  { poly: "200,400 100,300 200,200 300,300", c: [200, 304] }, // H7
  { poly: "400,400 300,300 200,400", c: [300, 370] }, // H8
  { poly: "400,200 300,300 400,400", c: [370, 300] }, // H9
  { poly: "400,200 300,100 200,200 300,300", c: [304, 200] }, // H10
  { poly: "400,0 300,100 400,200", c: [370, 100] }, // H11
  { poly: "400,0 200,0 300,100", c: [300, 30] }, // H12
];

export function renderNorthChart(chart, varga = "d1") {
  const occ = occupantsBySign(chart, varga);
  const lagnaSign = varga === "d9" ? chart.lagna.d9Sign : chart.lagna.sign;
  let cells = "";
  for (let house = 1; house <= 12; house++) {
    const sign = (lagnaSign + house - 1) % 12;
    const cell = NORTH_CELLS[house - 1];
    const lines = wrapAbbrs(occ[sign]);
    const [cx, cy] = cell.c;
    let inner = lines.length ? textBlock(lines, cx, cy, {}) : "";
    // Sign number (Aries=1..Pisces=12) under the graha block.
    const signY = cy + (lines.length ? (lines.length * 14) / 2 + 8 : 0);
    inner += `<text x="${cx}" y="${signY}" text-anchor="middle" dominant-baseline="middle" font-size="9" fill="#777">${sign + 1}</text>`;
    cells += `<g><polygon points="${cell.poly}" fill="none" stroke="none"/>${inner}</g>`;
  }
  return `<svg viewBox="0 0 400 400" class="chart-svg" role="img" aria-label="North Indian chart">
  <rect x="1" y="1" width="398" height="398" fill="#fff" stroke="#333" stroke-width="2"/>
  <g stroke="#333" stroke-width="1.2">
    <line x1="0" y1="0" x2="400" y2="400"/>
    <line x1="400" y1="0" x2="0" y2="400"/>
    <polygon points="200,0 400,200 200,400 0,200" fill="none"/>
  </g>
  ${cells}
</svg>`;
}

/* ------------------------------------------------------------------ */
/* South Indian (fixed-sign) chart                                     */
/* ------------------------------------------------------------------ */

// Sign index -> [row, col] in the 4x4 grid (signs are fixed in this style).
const SOUTH_POS = {
  11: [0, 0], 0: [0, 1], 1: [0, 2], 2: [0, 3],
  10: [1, 0], 3: [1, 3],
  9: [2, 0], 4: [2, 3],
  8: [3, 0], 7: [3, 1], 6: [3, 2], 5: [3, 3],
};

export function renderSouthChart(chart, varga = "d1", title = "") {
  const occ = occupantsBySign(chart, varga);
  const lagnaSign = varga === "d9" ? chart.lagna.d9Sign : chart.lagna.sign;
  let cells = "";
  for (let sign = 0; sign < 12; sign++) {
    const [row, col] = SOUTH_POS[sign];
    const x = col * 100, y = row * 100;
    const lines = wrapAbbrs(occ[sign]);
    let inner = `<text x="${x + 5}" y="${y + 13}" font-size="9" fill="#777">${SIGNS[sign]}</text>`;
    if (sign === lagnaSign) {
      inner += `<line x1="${x}" y1="${y}" x2="${x + 22}" y2="${y + 22}" stroke="#333" stroke-width="1"/>`;
    }
    if (lines.length) inner += textBlock(lines, x + 50, y + 56, {});
    cells += `<g><rect x="${x}" y="${y}" width="100" height="100" fill="#fff" stroke="#333" stroke-width="1"/>${inner}</g>`;
  }
  const center = `<rect x="100" y="100" width="200" height="200" fill="#fff" stroke="#333" stroke-width="1"/>
  <text x="200" y="192" text-anchor="middle" font-size="15" fill="#333">${title}</text>
  <text x="200" y="214" text-anchor="middle" font-size="10" fill="#777">Lahiri · Mean node</text>`;
  return `<svg viewBox="0 0 400 400" class="chart-svg" role="img" aria-label="South Indian chart">${cells}${center}</svg>`;
}
