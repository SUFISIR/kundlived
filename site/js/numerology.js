// KundliVed — Stage J: Numerology (Moolank / Bhagyank / Lo Shu).
// This is a MODERN / Chinese-derived system — NOT classical Vedic
// Jyotish. Only arithmetic is shown; every step is printed so the
// visitor can re-add the digits themselves.

export function digitalRoot(n) {
  let x = Math.abs(Math.trunc(n));
  while (x > 9) x = String(x).split("").reduce((a, d) => a + Number(d), 0);
  return x;
}
export function moolank(day) { return digitalRoot(day); }
export function bhagyank(y, m, d) {
  const s = String(y).padStart(4, "0") + String(m).padStart(2, "0") + String(d).padStart(2, "0");
  return digitalRoot(s.split("").reduce((a, ch) => a + Number(ch), 0));
}
export function loShu(y, m, d) {
  const s = String(y).padStart(4, "0") + String(m).padStart(2, "0") + String(d).padStart(2, "0");
  const counts = Array(10).fill(0);
  for (const ch of s) counts[Number(ch)]++;
  const mo = moolank(d), bh = bhagyank(y, m, d);
  const grid = { ...counts };
  grid[mo] = (grid[mo] || 0) + 1; // driver number joins the grid
  grid[bh] = (grid[bh] || 0) + 1; // destiny number joins the grid
  return { counts, grid, moolank: mo, bhagyank: bh, digitString: s };
}
// Lo Shu magic square layout (rows): 4 9 2 / 3 5 7 / 8 1 6
export const LO_SHU_LAYOUT = [[4, 9, 2], [3, 5, 7], [8, 1, 6]];
