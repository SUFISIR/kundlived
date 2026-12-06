// Stage J verification: numerology arithmetic (digital roots, Lo Shu
// counts incl. driver/destiny placement, magic-square constant 15).
import { digitalRoot, moolank, bhagyank, loShu, LO_SHU_LAYOUT } from "../js/numerology.js";
let pass = 0, fail = 0; const failures = [];
const check = (name, cond, extra = "") => { if (cond) pass++; else { fail++; failures.push(name + " " + extra); } };
check("digitalRoot 29 -> 2", digitalRoot(29) === 2);
check("digitalRoot 1996 -> 7", digitalRoot(1996) === 7);
check("golden moolank (29 May) = 2", moolank(29) === 2);
check("golden bhagyank 29-05-1996: 2+9+0+5+1+9+9+6=41 -> 5", bhagyank(1996, 5, 29) === 5);
check("bhagyank 01-01-2000: 4 -> 4", bhagyank(2000, 1, 1) === 4);
const ls = loShu(1996, 5, 29);
check("lo shu digit string", ls.digitString === "19960529");
check("lo shu counts: three 9s", ls.counts[9] === 3 && ls.counts[1] === 1 && ls.counts[5] === 1 && ls.counts[2] === 1 && ls.counts[6] === 1 && ls.counts[0] === 1);
check("lo shu grid adds moolank+bhagyank", ls.grid[2] === ls.counts[2] + 1 && ls.grid[5] === ls.counts[5] + 1);
check("layout is the magic square (rows/cols sum 15)", LO_SHU_LAYOUT.every((r) => r.reduce((a, b) => a + b, 0) === 15) && [0, 1, 2].every((c) => LO_SHU_LAYOUT[0][c] + LO_SHU_LAYOUT[1][c] + LO_SHU_LAYOUT[2][c] === 15));
console.log(`Stage J: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
