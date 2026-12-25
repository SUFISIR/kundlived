#!/usr/bin/env python3
"""Phase A (Mega Round 2) oracle fixtures.

Independent implementations, written for this fixture only:
  - pyswisseph (the C library through its Python binding — a different
    binding and different driver code from the site's WASM build) for
    trigger-date crossings, ayanamsa values, fixed-star positions,
    equatorial declinations, stations, combustion windows, yuddha
    windows, one ephemeris day and Saturn sign ingresses.
  - PyJHora 5.0.6 for Masa Pravesha monthly moments + chart signs
    (drik.next_solar_date / charts.rasi_chart).
Eclipse dates/types/Saros are NOT generated here: verify-phaseA.mjs
carries the NASA Five Millennium Canon values as literals, exactly as
verify-stageG.mjs does for its span.
"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "research_notes", "kundli-github-upgrade-20261206", "venv", "lib", "python3.12", "site-packages"))
sys.path.insert(0, os.path.expanduser("~/workspace"))
import swisseph as swe
from jhora.panchanga import drik
from jhora.horoscope.chart import charts
from jhora import utils

FLAGS = swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_TRUEPOS | swe.FLG_NOGDEFL | swe.FLG_NONUT | swe.FLG_SPEED
swe.set_sid_mode(swe.SIDM_LAHIRI, 0, 0)
BODIES = {"Sun": swe.SUN, "Moon": swe.MOON, "Mars": swe.MARS, "Mercury": swe.MERCURY,
          "Jupiter": swe.JUPITER, "Venus": swe.VENUS, "Saturn": swe.SATURN, "Rahu": swe.MEAN_NODE}

def _u(r):
    return r[0] if isinstance(r[0], (tuple, list)) else r

def lon(jd, body):
    return _u(swe.calc_ut(jd, body, FLAGS))[0] % 360.0

def bisect_cross(jd_lo, jd_hi, fn):
    flo = fn(jd_lo)
    for _ in range(60):
        mid = (jd_lo + jd_hi) / 2
        if (fn(mid) < 0) == (flo < 0):
            jd_lo = mid
        else:
            jd_hi = mid
    return (jd_lo + jd_hi) / 2

def crossings(body, target, jd0, jd1, step):
    fn = lambda jd: ((lon(jd, body) - target + 540) % 360) - 180
    out, prev_jd, prev_f = [], jd0, fn(jd0)
    jd = jd0 + step
    while jd <= jd1:
        f = fn(jd)
        if prev_f < 0 <= f or f < 0 <= prev_f:
            if abs(f - prev_f) < 180:
                out.append(bisect_cross(prev_jd, jd, fn))
        prev_jd, prev_f = jd, f
        jd += step
    return out

GOLD = ("golden", (1996, 5, 29), (16, 59, 0), drik.Place("Hisar", 29.1492, 75.7217, 5.5))
name, dob, tob, place = GOLD
jd_local = utils.julian_day_number(dob, tob)
jd_ut = jd_local - place.timezone / 24.0
rec = {"name": name, "dob": dob, "tob": tob, "lat": place.latitude, "lon": place.longitude,
       "tz": place.timezone, "jdUt": jd_ut}

# --- natal points (pyswisseph) ---
natal = {n: lon(jd_ut, b) for n, b in BODIES.items()}
natal["Ketu"] = (natal["Rahu"] + 180) % 360
asc = swe.houses(jd_ut, place.latitude, place.longitude, b"W")
natal["Lagna"] = (asc[1][0] - swe.get_ayanamsa_ut(jd_ut)) % 360
rec["natal"] = natal

# --- 1. Gochar trigger samples, 2026-01-01 .. 2031-01-01 UT ---
J0, J1 = swe.julday(2026, 1, 1, 0), swe.julday(2031, 1, 1, 0)
STEPS = {"Moon": 0.25, "Sun": 0.5, "Mercury": 0.5, "Venus": 0.5, "Mars": 1.0, "Jupiter": 2.0, "Saturn": 3.0, "Rahu": 3.0}
rec["triggers"] = []
for tb, tp in [("Saturn", "Moon"), ("Jupiter", "Lagna"), ("Mars", "Sun"), ("Rahu", "Moon"), ("Sun", "Saturn"), ("Mercury", "Mercury"), ("Jupiter", "Moon"), ("Moon", "Lagna"), ("Venus", "Venus")]:
    xs = crossings(BODIES[tb], natal[tp], J0, J1, STEPS[tb])
    rec["triggers"].append({"transit": tb, "point": tp, "jds": [round(x, 5) for x in xs]})
    print("trigger", tb, "over", tp, len(xs))

# --- 3. Ayanamsa values for every Swiss sidereal mode at the birth JD ---
rec["ayanamsas"] = {}
for mode in range(0, 47):  # modes 0..46 (43-46 added by swisseph-wasm 1.1.0)
    swe.set_sid_mode(mode, 0, 0)
    rec["ayanamsas"][str(mode)] = round(swe.get_ayanamsa_ut(jd_ut), 6)
swe.set_sid_mode(swe.SIDM_LAHIRI, 0, 0)

# --- 4. Fixed stars: sidereal (Lahiri) at birth + tropical at J2000 ---
STARS = ["Algol", "Alcyone", "Aldebaran", "Capella", "Sirius", "Procyon", "Regulus",
         "Alkaid", "Gienah Corvi", "Spica", "Arcturus", "Polaris", "Vega", "Deneb Algedi", "Altair"]
rec["stars"] = {}
for s in STARS:
    r = _u(swe.fixstar2_ut(s, jd_ut, FLAGS))
    rec["stars"][s] = {"abs": round(r[0] % 360, 5), "mag": swe.fixstar2_mag(s)[0]}
rec["starsJ2000Tropical"] = {s: round(_u(swe.fixstar2_ut(s, 2451545.0, swe.FLG_SWIEPH))[0] % 360, 5) for s in ["Spica", "Regulus"]}

# --- 6b. True equatorial declinations at birth (geocentric) ---
EQ = swe.FLG_SWIEPH | swe.FLG_EQUATORIAL | swe.FLG_TRUEPOS | swe.FLG_NOGDEFL | swe.FLG_NONUT
rec["declinations"] = {n: round(_u(swe.calc_ut(jd_ut, b, EQ))[1], 5) for n, b in BODIES.items() if n != "Rahu"}
rec["obliquity"] = round(_u(swe.calc_ut(jd_ut, swe.ECL_NUT, 0))[0], 5)

# --- 6a. Stations in 2026 (Mercury, Mars, Saturn): speed sign changes ---
def stations(body, jd0, jd1, step=0.5):
    fn = lambda jd: _u(swe.calc_ut(jd, body, FLAGS))[3]
    out, pj, pf = [], jd0, fn(jd0)
    jd = jd0 + step
    while jd <= jd1:
        f = fn(jd)
        if (pf < 0) != (f < 0):
            root = bisect_cross(pj, jd, fn)
            out.append({"jd": round(root, 5), "toRetro": f < 0})
        pj, pf = jd, f
        jd += step
    return out
Y0, Y1 = swe.julday(2026, 1, 1, 0), swe.julday(2027, 1, 1, 0)
rec["stations2026"] = {n: stations(BODIES[n], Y0, Y1) for n in ["Mercury", "Mars", "Saturn"]}
print("stations", {k: len(v) for k, v in rec["stations2026"].items()})

# --- 6a. Combustion windows: Jupiter in 2026 (orb 11), Venus in 2027 (orb 10/8) ---
def combustion(body, orb_day, orb_retro, jd0, jd1, step=0.5):
    def inside(jd):
        d = abs(((lon(jd, body) - lon(jd, swe.SUN) + 540) % 360) - 180)
        orb = orb_retro if _u(swe.calc_ut(jd, body, FLAGS))[3] < 0 else orb_day
        return d < orb
    out, pj, pin = [], jd0, inside(jd0)
    jd = jd0 + step
    while jd <= jd1:
        pin2 = inside(jd)
        if pin2 != pin:
            lo_, hi_ = pj, jd
            for _ in range(50):
                mid = (lo_ + hi_) / 2
                if inside(mid) == pin:
                    lo_ = mid
                else:
                    hi_ = mid
            out.append(round((lo_ + hi_) / 2, 5))
        pj, pin = jd, pin2
        jd += step
    return out
rec["combustion"] = {
    "jupiter2026": combustion(swe.JUPITER, 11, 11, Y0, Y1),
    "venus2027": combustion(swe.VENUS, 10, 8, swe.julday(2027, 1, 1, 0), swe.julday(2028, 1, 1, 0)),
}
print("combustion", rec["combustion"])

# --- 6a. Yuddha windows in 2026: pairs among the five star-planets within 1 deg ---
rec["yuddha2026"] = []
FIVE = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
for i in range(len(FIVE)):
    for j in range(i + 1, len(FIVE)):
        a, b = BODIES[FIVE[i]], BODIES[FIVE[j]]
        diff = lambda jd: abs(((lon(jd, a) - lon(jd, b) + 540) % 360) - 180)
        jd, cur = Y0, None
        while jd <= Y1:
            d = diff(jd)
            if d < 1 and cur is None:
                cur = {"pair": [FIVE[i], FIVE[j]], "from": jd, "minJd": jd, "min": d}
            if cur is not None:
                if d < cur["min"]:
                    cur["min"], cur["minJd"] = d, jd
                if d >= 1:
                    cur["to"] = jd
                    rec["yuddha2026"].append({k: (round(v, 5) if isinstance(v, float) else v) for k, v in cur.items()})
                    cur = None
            jd += 0.5
print("yuddha2026", len(rec["yuddha2026"]))

# --- 7. Masa Pravesha via PyJHora: year starting at completed years C=30 ---
drik.set_ayanamsa_mode("LAHIRI")
C = 30
rec["masa"] = {"completedYears": C, "months": []}
for m in range(1, 13):
    jd_m_local = drik.next_solar_date(jd_local, place, years=C + 1, months=m)
    pp = charts.rasi_chart(jd_local, place, years=C + 1, months=m)
    signs = {str(row[0]): row[1][0] for row in pp}
    lag_deg = pp[0][1][0] * 30 + pp[0][1][1]
    node_abs = {str(row[0]): row[1][0] * 30 + row[1][1] for row in pp if row[0] in (7, 8)}
    rec["masa"]["months"].append({"month": m, "jdUt": jd_m_local - place.timezone / 24.0, "lagnaAbs": lag_deg, "signs": signs, "nodeAbs": node_abs})
print("masa months", len(rec["masa"]["months"]))

# --- 8a. Ephemeris day: 2027-01-15 00:00 UT, sidereal Lahiri ---
e_jd = swe.julday(2027, 1, 15, 0)
rec["ephemerisDay"] = {"jd": e_jd, "positions": {n: round(lon(e_jd, b), 5) for n, b in BODIES.items()}}
rec["ephemerisDay"]["positions"]["Ketu"] = round((rec["ephemerisDay"]["positions"]["Rahu"] + 180) % 360, 5)

# --- 8b. Saturn sign ingresses 2020..2045 (for the lifetime Sade Sati table) ---
def saturn_ing():
    out = []
    jd0, jd1 = swe.julday(1996, 1, 1, 0), swe.julday(2087, 1, 1, 0)
    prev_jd, prev_sign = jd0, int(lon(jd0, swe.SATURN) // 30)
    jd = jd0 + 2
    while jd <= jd1:
        s = int(lon(jd, swe.SATURN) // 30)
        if s != prev_sign:
            fn = lambda x: ((lon(x, swe.SATURN) - (prev_sign + 1) % 12 * 30 + 540) % 360) - 180 if False else ((lon(x, swe.SATURN) % 30) - 15)
            # bisect on degrees-into-sign wrapping: use signed distance to the boundary crossed
            target = (s * 30) if abs(s - prev_sign) == 1 or (prev_sign, s) in [(11, 0), (0, 11)] else None
            lo_, hi_ = prev_jd, jd
            for _ in range(50):
                mid = (lo_ + hi_) / 2
                if int(lon(mid, swe.SATURN) // 30) == prev_sign:
                    lo_ = mid
                else:
                    hi_ = mid
            out.append({"jd": round((lo_ + hi_) / 2, 4), "toSign": s})
            prev_sign = s
        prev_jd = jd
        jd += 2
    return out
rec["saturnIngresses"] = saturn_ing()
print("saturn ingresses", len(rec["saturnIngresses"]))

out = {"charts": [rec]}
path = os.path.join(os.path.dirname(__file__), "reference-phaseA.json")
with open(os.path.abspath(path), "w") as f:
    json.dump(out, f, indent=1)
print("wrote", os.path.abspath(path))
