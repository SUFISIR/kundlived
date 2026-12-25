/**
 * Phase 0 WASM feasibility spike — swisseph-wasm
 * Computes the golden chart's Moon and Lagna for 29 May 1996, 16:59 IST,
 * Hisar (29.1492 N, 75.7217 E), Lahiri ayanamsa, and compares against
 * qa/golden-chart.json:
 *   Moon  abs sidereal 179.995 (Virgo 29.995)  tolerance ±0.01 deg
 *   Lagna abs sidereal 195.483 (Libra 15.483)  tolerance ±0.05 deg
 */
import SwissEph from "swisseph-wasm";

const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra",
               "Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const fmt = (abs) => `${SIGNS[Math.floor(abs / 30)]} ${(abs % 30).toFixed(4)}`;

const swe = new SwissEph();
await swe.initSwissEph();

// 16:59 IST = 11:29 UTC
const jd = swe.julday(1996, 5, 29, 11 + 29 / 60);
swe.set_sid_mode(swe.SE_SIDM_LAHIRI, 0, 0);
const flags = swe.SEFLG_SWIEPH | swe.SEFLG_SIDEREAL;

const moon = swe.calc_ut(jd, swe.SE_MOON, flags);
// this build returns numeric-keyed objects: {"0": longitude, "1": latitude, ...}
const moonAbs = moon[0] ?? moon.longitude;
const ayanamsa = swe.get_ayanamsa(jd);

const h = swe.houses(jd, 29.1492, 75.7217, "W");
const ascTropical = (h.ascmc ?? h.ascendant ?? h[0])[0];
const lagnaAbs = ((ascTropical - ayanamsa) % 360 + 360) % 360;

console.log("ayanamsa (Lahiri):", ayanamsa.toFixed(6));
console.log("Moon :", fmt(moonAbs), "| abs", moonAbs.toFixed(4),
            "| diff vs golden 179.995:", Math.abs(moonAbs - 179.995).toFixed(4));
console.log("Lagna:", fmt(lagnaAbs), "| abs", lagnaAbs.toFixed(4),
            "| diff vs golden 195.483:", Math.abs(lagnaAbs - 195.483).toFixed(4));

const moonOK = Math.abs(moonAbs - 179.995) <= 0.01;
const lagnaOK = Math.abs(lagnaAbs - 195.483) <= 0.05;
console.log("MOON:", moonOK ? "PASS" : "FAIL", "| LAGNA:", lagnaOK ? "PASS" : "FAIL");
swe.close();
process.exit(moonOK && lagnaOK ? 0 : 1);
