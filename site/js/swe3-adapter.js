/**
 * swe3-adapter.js — Swiss Ephemeris 3 adapter (Stage 5b).
 *
 * The site's calculation modules were written against the
 * swisseph-wasm 1.1.0 wrapper shape (Swiss Ephemeris 2.10.03):
 * `new SwissEph()`, `await initSwissEph()`, methods returning bare
 * arrays / numbers / { cusps, ascmc } / { retFlag, tret, attr }, null
 * on eclipse/rise/fixed-star failure, and a throw on calc/solcross
 * failure. This adapter exposes exactly that shape over the official
 * swe3wasm 3.2.0 package (Swiss Ephemeris 3.02.00, vendored in
 * lib/swe3-3.2.0/, AGPL-3.0-or-later), whose native API returns
 * { retflag, xx, serr }-style objects and reports errors as a
 * negative retflag (ERR, or -2 for "rise or set not found") with the
 * message in serr. No ephemeris value is
 * changed here — only result shapes and error semantics are mapped.
 *
 * Range: SE3's ephemeris (JPL DE441 basis) is built into the WASM
 * binary for 1200–2400 and there is no Moshier fallback, so position
 * calls outside that range fail (calc_ut throws, the null-returning
 * calls return null) instead of silently degrading as SE 2.10 did.
 * EPHEMERIS_JD_MIN/MAX below are the measured built-in edges
 * (JD 2159357.5 = 1200-01-08 Gregorian, the Julian-calendar
 * 1200-01-01 the ephemeris files start at; JD 2597641.5 =
 * 2400-01-01 Gregorian, exclusive).
 */
import initSwe3 from "../lib/swe3-3.2.0/swe3wasm.mjs";
import * as constants from "../lib/swe3-3.2.0/constants.mjs";

export const EPHEMERIS_JD_MIN = 2159357.5;
export const EPHEMERIS_JD_MAX = 2597641.5; // exclusive

export default class SwissEph {
  #swe = null;
  #lastError = "";

  constructor() {
    // Constants (SE_*, SEFLG_*, SE_SIDM_* — all 47 predefined ayanamsa
    // modes, enumerated dynamically by phasea.js) as own enumerable
    // properties, available before init like the old wrapper's fields.
    Object.assign(this, constants);
  }

  async initSwissEph() {
    this.#swe = await initSwe3();
  }

  get #api() {
    if (!this.#swe) throw new Error("SwissEph not initialized. Call await initSwissEph() first.");
    return this.#swe;
  }

  getLastError() {
    return this.#lastError;
  }

  // The C search functions loop until they converge, so NaN/Infinity or
  // absurd input can hang them (the old wrapper guarded the same way).
  #valid(jd, geopos) {
    if (!Number.isFinite(jd) || Math.abs(jd) > 1e7) return false;
    if (geopos && (!Number.isFinite(geopos[0]) || !Number.isFinite(geopos[1]) || Math.abs(geopos[1]) > 90)) return false;
    return true;
  }

  julday(year, month, day, hour) {
    return this.#api.julday(year, month, day, hour, this.SE_GREG_CAL);
  }

  revjul(julianDay, gregflag = 1) {
    const r = this.#api.revjul(julianDay, gregflag);
    return { year: r.jyear, month: r.jmon, day: r.jday, hour: r.jut };
  }

  calc_ut(julianDay, body, flags) {
    const r = this.#api.calc_ut(julianDay, body, flags);
    this.#lastError = r.serr || "";
    if (r.retflag === this.ERR) throw new Error(`Error in swe_calc_ut: ${r.serr || "calculation failed"}`);
    return r.xx;
  }

  deltat(julianDay) {
    return this.#api.deltat(julianDay);
  }

  sidtime(julianDay) {
    return this.#api.sidtime(julianDay);
  }

  version() {
    return this.#api.version();
  }

  set_sid_mode(sidMode, t0 = 0, ayanT0 = 0) {
    this.#api.set_sid_mode(sidMode, t0, ayanT0);
  }

  get_ayanamsa(julianDay) {
    return this.#api.get_ayanamsa(julianDay);
  }

  get_ayanamsa_ut(julianDay) {
    return this.#api.get_ayanamsa_ut(julianDay);
  }

  houses(julianDay, geoLat, geoLon, houseSystem) {
    const r = this.#api.houses(julianDay, geoLat, geoLon, houseSystem);
    this.#lastError = r.serr || "";
    return { cusps: r.cusps, ascmc: r.ascmc };
  }

  houses_ex(julianDay, iflag, geoLat, geoLon, houseSystem) {
    const r = this.#api.houses_ex(julianDay, iflag, geoLat, geoLon, houseSystem);
    this.#lastError = r.serr || "";
    return { cusps: r.cusps, ascmc: r.ascmc };
  }

  solcross_ut(x2cross, julianDayUT, flags) {
    if (!this.#valid(julianDayUT) || !Number.isFinite(x2cross)) {
      throw new Error("Error in swe_solcross_ut: arguments must be finite numbers");
    }
    const r = this.#api.solcross_ut(x2cross, julianDayUT, flags);
    // The C crossing functions signal an error by returning start − 1.
    if (!(r.retval >= julianDayUT - 0.5)) {
      this.#lastError = r.serr || "no crossing found";
      throw new Error(`Error in swe_solcross_ut: ${this.#lastError}`);
    }
    this.#lastError = r.serr || "";
    return r.retval;
  }

  // Returns tret as an array (event JD at [0]), or null on error /
  // no rise-set — the shape daily.js & friends already consume.
  rise_trans(julianDay, planet, starName, epheFlag, rsmi, geopos, atpress, attemp) {
    if (!this.#valid(julianDay, geopos)) return null;
    const r = this.#api.rise_trans(julianDay, planet, starName ?? "", epheFlag, rsmi, geopos, atpress, attemp);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : [r.tret];
  }

  sol_eclipse_when_glob(julianDayStart, flags, eclipseType, backward) {
    if (!this.#valid(julianDayStart)) return null;
    const r = this.#api.sol_eclipse_when_glob(julianDayStart, flags, eclipseType, backward);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : { retFlag: r.retflag, tret: r.tret };
  }

  sol_eclipse_where(julianDay, flags) {
    if (!this.#valid(julianDay)) return null;
    const r = this.#api.sol_eclipse_where(julianDay, flags);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : { retFlag: r.retflag, geopos: r.geopos, attr: r.attr };
  }

  lun_eclipse_when(julianDayStart, flags, eclipseType, backward) {
    if (!this.#valid(julianDayStart)) return null;
    const r = this.#api.lun_eclipse_when(julianDayStart, flags, eclipseType, backward);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : { retFlag: r.retflag, tret: r.tret };
  }

  lun_eclipse_how(julianDay, flags, geopos) {
    if (!this.#valid(julianDay, geopos)) return null;
    const r = this.#api.lun_eclipse_how(julianDay, flags, geopos);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : { retFlag: r.retflag, attr: r.attr };
  }

  fixstar2_ut(star, julianDay, flags) {
    const r = this.#api.fixstar2_ut(star, julianDay, flags);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : r.xx;
  }

  fixstar2_mag(star) {
    const r = this.#api.fixstar2_mag(star);
    this.#lastError = r.serr || "";
    return r.retflag < 0 ? null : r.mag;
  }
}
