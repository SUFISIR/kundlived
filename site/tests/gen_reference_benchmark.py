#!/usr/bin/env python3
"""Pre-launch benchmark oracle: 34 edge-case charts via PyJHora 5.0.6
(drik.sidereal_longitude / ascendant / tithi / nakshatra; mean node via
PyJHora's own sidereal_longitude path). Jagannatha Hora is Windows-only
and cannot run here; Drik Panchang is a secondary reference whose known
+0.17° lagna offset is documented on the Methodology page."""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "research_notes", "kundli-github-upgrade-20261206", "venv", "lib", "python3.12", "site-packages"))
import swisseph as swe
from jhora.panchanga import drik
from jhora import utils

# name, category, (y,m,d), (h,mi), lat, lon, tz_hours
CASES = [
    ("golden-control", "control", (1996, 5, 29), (16, 59), 29.1492, 75.7217, 5.5),
    ("midnight-delhi", "midnight birth", (2000, 1, 1), (0, 0), 28.6139, 77.2090, 5.5),
    ("midnight-london", "midnight birth", (1990, 6, 15), (0, 1), 51.5074, -0.1278, 1.0),
    ("eclipse-lunar-2026", "eclipse date", (2026, 3, 3), (12, 0), 28.6139, 77.2090, 5.5),
    ("eclipse-solar-2026", "eclipse date", (2026, 8, 12), (18, 30), 51.5074, -0.1278, 1.0),
    ("tromso-midnight-sun", "high latitude / polar day", (2026, 6, 21), (12, 0), 69.6492, 18.9560, 2.0),
    ("tromso-polar-night", "high latitude / polar night", (2026, 1, 5), (12, 0), 69.6492, 18.9560, 1.0),
    ("oslo-winter", "high latitude", (1980, 12, 25), (8, 0), 59.9139, 10.7522, 1.0),
    ("edmonton", "high latitude", (1975, 3, 10), (22, 15), 53.5461, -113.4938, -7.0),
    ("london-1985-night", "night birth", (1985, 7, 4), (23, 45), 51.5074, -0.1278, 1.0),
    ("delhi-1947-midnight", "pre-1970 / historic", (1947, 8, 15), (0, 0), 28.6139, 77.2090, 5.5),
    ("delhi-1950", "pre-1970", (1950, 6, 15), (6, 0), 28.6139, 77.2090, 5.5),
    ("dst-london-spring", "DST transition day", (1985, 3, 31), (1, 30), 51.5074, -0.1278, 1.0),
    ("dst-ny-fall", "DST transition day", (1990, 10, 28), (1, 30), 40.7128, -74.0060, -4.0),
    ("ny-1990", "control", (1990, 11, 23), (8, 15), 40.7128, -74.0060, -5.0),
    ("sydney", "southern hemisphere", (1992, 11, 20), (14, 40), -33.8688, 151.2093, 11.0),
    ("auckland-dateline", "date line", (2001, 2, 14), (9, 5), -36.8485, 174.7633, 13.0),
    ("quito-equator", "equator", (1988, 9, 23), (12, 0), -0.1807, -78.4678, -5.0),
    ("reykjavik-1970", "high latitude / pre-1970 boundary", (1970, 1, 1), (0, 30), 64.1466, -21.9426, 0.0),
    ("kathmandu-45min-tz", "45-minute timezone", (1999, 4, 14), (7, 15), 27.7172, 85.3240, 5.75),
    ("tehran-half-tz", "half-hour timezone", (1979, 2, 11), (11, 0), 35.6892, 51.3890, 3.5),
    ("mumbai-1900-lmt", "pre-1906 LMT offset", (1900, 1, 1), (6, 0), 19.0760, 72.8777, 353 / 60),
    ("retrograde-season", "Mercury retrograde season", (2026, 3, 10), (10, 0), 28.6139, 77.2090, 5.5),
    ("moon-libra-frame", "Moon sign boundary", (1996, 5, 29), (17, 2), 29.1492, 75.7217, 5.5),
    ("leap-day-2000", "leap day", (2000, 2, 29), (12, 0), 28.6139, 77.2090, 5.5),
    ("unix-rollover-2038", "far future", (2038, 1, 19), (3, 14), 28.6139, 77.2090, 5.5),
    ("delhi-2050", "far future", (2050, 7, 7), (7, 7), 28.6139, 77.2090, 5.5),
    ("delhi-1850", "far past", (1850, 5, 5), (5, 5), 28.6139, 77.2090, 332 / 60),
    ("honolulu", "pacific", (1995, 12, 25), (23, 55), 21.3099, -157.8581, -10.0),
    ("anchorage-solstice", "high latitude", (2010, 6, 21), (0, 30), 61.2181, -149.9003, -8.0),
    ("perth", "southern hemisphere", (1983, 4, 25), (16, 20), -31.9505, 115.8605, 8.0),
    ("capetown-1969", "pre-1970 / southern", (1969, 7, 20), (20, 17), -33.9249, 18.4241, 2.0),
]
BODIES = [swe.SUN, swe.MOON, swe.MARS, swe.MERCURY, swe.JUPITER, swe.VENUS, swe.SATURN]
out = []
for name, cat, dob, tob, lat, lon, tz in CASES:
    drik.set_ayanamsa_mode("LAHIRI")
    place = drik.Place(name, lat, lon, tz)
    jd_local = utils.julian_day_number(dob, (tob[0], tob[1], 0))
    jd_utc = jd_local - tz / 24.0
    try:
        lag = drik.ascendant(jd_local, place)
        lagna_abs = lag[0] * 30 + lag[1]
    except Exception as e:
        lagna_abs = None
        print(name, "PYJHORA ASCENDANT ERROR:", e)
    rec = {"name": name, "category": cat, "dob": dob, "tob": tob, "lat": lat, "lon": lon, "tz": tz,
           "lagnaAbs": lagna_abs, "grahas": []}
    for b in BODIES:
        rec["grahas"].append(drik.sidereal_longitude(jd_utc, b, place))
    rec["grahas"].append(drik.sidereal_longitude(jd_utc, swe.MEAN_NODE, place))
    rahu = rec["grahas"][-1]
    rec["grahas"].append((rahu + 180.0) % 360.0)
    rec["tithi"] = drik.tithi(jd_local, place)[0]
    rec["moonNak"] = drik.nakshatra(jd_local, place)[0]
    out.append(rec)
    print(name, "lagna", None if lagna_abs is None else round(lagna_abs, 3))
# sunrise/sunset-exact cases for Hisar on the golden date
place = drik.Place("Hisar", 29.1492, 75.7217, 5.5)
drik.set_ayanamsa_mode("LAHIRI")
jd0 = utils.julian_day_number((1996, 5, 29), (0, 0, 0))
sr = drik.sunrise(jd0, place)[0]; ss = drik.sunset(jd0, place)[0]
for name, cat, fh in [("sunrise-exact-hisar", "exact sunrise birth", sr), ("sunset-exact-hisar", "exact sunset birth", ss)]:
    h = int(fh); mi = int((fh - h) * 60); sec = ((fh - h) * 60 - mi) * 60
    jd_local = utils.julian_day_number((1996, 5, 29), (h, mi, sec))
    jd_utc = jd_local - 5.5 / 24.0
    lag = drik.ascendant(jd_local, place)
    rec = {"name": name, "category": cat, "dob": (1996, 5, 29), "tob": (h, mi, round(sec, 1)), "lat": 29.1492, "lon": 75.7217, "tz": 5.5,
           "lagnaAbs": lag[0] * 30 + lag[1], "grahas": []}
    for b in BODIES:
        rec["grahas"].append(drik.sidereal_longitude(jd_utc, b, place))
    rec["grahas"].append(drik.sidereal_longitude(jd_utc, swe.MEAN_NODE, place))
    rec["grahas"].append((rec["grahas"][-1] + 180.0) % 360.0)
    rec["tithi"] = drik.tithi(jd_local, place)[0]
    rec["moonNak"] = drik.nakshatra(jd_local, place)[0]
    out.append(rec)
    print(name, "at", fh, "lagna", round(rec["lagnaAbs"], 3))
path = os.path.join(os.path.dirname(__file__), "..", "tests", "reference-benchmark.json")
with open(os.path.abspath(path), "w") as f:
    json.dump({"cases": out}, f, indent=1)
print("wrote", len(out), "cases")
