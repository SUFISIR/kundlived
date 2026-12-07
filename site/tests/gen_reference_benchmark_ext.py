#!/usr/bin/env python3
"""Benchmark expansion (Phase 0.2): grows reference-benchmark.json from
the original 36 KundliVed edge cases toward 100+ golden charts.

Run AFTER gen_reference_benchmark.py (which produces the base 36).
This script loads that file, stamps a `source` on every base case, and
appends:

  1. Every chart input shipped in PyJHora 5.0.6's own test corpus —
     jhora/tests/book_chart_data.py (P.V.R. Narasimha Rao's book
     examples) and the inline chart inputs inside jhora/tests/
     pvr_tests.py. These are "JHora-agreement" fixtures: the birth
     inputs are published by the PyJHora project; the expected values
     are computed here with PyJHora 5.0.6 itself, exactly like the
     base set. They prove engine agreement, not sky accuracy — the
     accuracy evidence is the Skyfield/DE440 ladder (oracle_ladder.py).
  2. A second KundliVed edge-case wave: Calcutta Time and Bombay Time
     survivals (offsets tzdb does not model, entered explicitly),
     wartime IST +6:30, LMT-era births (offset = longitude x 4 min),
     the Gregorian cutover day, year 1000, year 2300, 78N / Antarctic
     latitudes, the antimeridian, UTC+14, a DST-gap wall time, the
     2027 total eclipse, and the Moon's sign-crossing second on the
     golden chart.

Astro-Databank AA-rated charts were planned for this wave but the
Databank is behind a bot check from this build environment, so no
ADB data was taken — better zero cases than unverified provenance.

Dedupes on (dob, tob, lat, lon, tz). Writes the merged file back to
tests/reference-benchmark.json.
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
VENV = os.path.join(HERE, "..", "..", "..", "research_notes",
                    "kundli-github-upgrade-20261206", "venv", "lib",
                    "python3.12", "site-packages")
sys.path.insert(0, os.path.abspath(VENV))
import swisseph as swe
from jhora.panchanga import drik
from jhora import utils

REF = os.path.join(HERE, "reference-benchmark.json")
BASE_SOURCE = ("KundliVed edge-case set — inputs chosen by KundliVed; "
               "expected values PyJHora 5.0.6 (engine-agreement fixture)")
PVR_SOURCE = ("PyJHora 5.0.6 test corpus (pvr_tests / book_chart_data — "
              "P.V.R. Narasimha Rao book examples); expected values "
              "PyJHora 5.0.6 (JHora-agreement fixture)")
EDGE2_SOURCE = ("KundliVed edge-case set, wave 2 — inputs chosen by "
                "KundliVed; expected values PyJHora 5.0.6 "
                "(engine-agreement fixture)")

BODIES = [swe.SUN, swe.MOON, swe.MARS, swe.MERCURY, swe.JUPITER,
          swe.VENUS, swe.SATURN]


def compute(name, cat, dob, tob, lat, lon, tz, source):
    drik.set_ayanamsa_mode("LAHIRI")
    place = drik.Place(name, lat, lon, tz)
    tob3 = (tob[0], tob[1], tob[2] if len(tob) > 2 else 0)
    jd_local = utils.julian_day_number(dob, tob3)
    jd_utc = jd_local - tz / 24.0
    try:
        lag = drik.ascendant(jd_local, place)
        lagna_abs = lag[0] * 30 + lag[1]
    except Exception as e:
        lagna_abs = None
        print(name, "PYJHORA ASCENDANT ERROR:", e)
    rec = {"name": name, "category": cat, "dob": list(dob),
           "tob": list(tob3), "lat": lat, "lon": lon, "tz": tz,
           "lagnaAbs": lagna_abs, "grahas": [], "source": source}
    for b in BODIES:
        rec["grahas"].append(drik.sidereal_longitude(jd_utc, b, place))
    rec["grahas"].append(drik.sidereal_longitude(jd_utc, swe.MEAN_NODE, place))
    rec["grahas"].append((rec["grahas"][-1] + 180.0) % 360.0)
    rec["tithi"] = drik.tithi(jd_local, place)[0]
    rec["moonNak"] = drik.nakshatra(jd_local, place)[0]
    return rec


def key(rec):
    return (tuple(rec["dob"]), tuple(rec["tob"]),
            round(rec["lat"], 4), round(rec["lon"], 4), round(rec["tz"], 4))


def safe_num(expr):
    expr = expr.strip()
    if not re.fullmatch(r"[0-9+\-*/.() ]+", expr):
        raise ValueError("unsafe expr: " + expr)
    return eval(expr, {"__builtins__": {}}, {})


def main():
    # 0. Regenerate the base set so this script is self-contained.
    subprocess.run([sys.executable,
                    os.path.join(HERE, "gen_reference_benchmark.py")],
                   check=True, capture_output=True)
    with open(REF) as f:
        data = json.load(f)
    cases = data["cases"]
    for c in cases:
        c.setdefault("source", BASE_SOURCE)
    seen = {key(c) for c in cases}
    added = []

    def add(rec):
        if key(rec) in seen:
            return
        seen.add(key(rec))
        added.append(rec)
        cases.append(rec)

    # 1a. book_chart_data.py charts (inputs only; values computed here).
    from jhora.tests import book_chart_data as bcd
    named = {3: "vajpayee", 6: "pvr-narasimha-rao", 7: "reagan",
             9: "shivaji", 10: "akbar"}
    i = 1
    while hasattr(bcd, f"chart_{i}_dob"):
        dob = getattr(bcd, f"chart_{i}_dob")
        tob = getattr(bcd, f"chart_{i}_tob")
        place = getattr(bcd, f"chart_{i}_place")
        label = named.get(i, f"chart-{i}")
        add(compute(f"pvr-book-{label}", "PyJHora book chart",
                    dob, tob, place.latitude, place.longitude,
                    place.timezone, PVR_SOURCE))
        i += 1

    # 1b. Inline chart inputs inside pvr_tests.py: a window scanner —
    # dob/tob/place assignments that appear within 1200 characters of
    # each other form one chart input (the file's own grouping).
    pvr_path = os.path.join(VENV, "jhora", "tests", "pvr_tests.py")
    text = open(pvr_path).read()
    named_places = {}
    for m in re.finditer(
            r"^(\w+)\s*=\s*drik\.Place\('[^']*',\s*([^,]+),\s*([^,]+),\s*([^)]+)\)",
            text, re.M):
        try:
            named_places[m.group(1)] = (safe_num(m.group(2)),
                                        safe_num(m.group(3)),
                                        safe_num(m.group(4)))
        except ValueError:
            pass
    tokens = []
    for m in re.finditer(r"dob\s*=\s*\((\d+),\s*(\d+),\s*(\d+)\)", text):
        tokens.append((m.start(), "dob", tuple(int(x) for x in m.groups())))
    for m in re.finditer(r"tob\s*=\s*\((\d+),\s*(\d+)(?:,\s*(\d+(?:\.\d+)?))?\)", text):
        tokens.append((m.start(), "tob", (int(m.group(1)), int(m.group(2)),
                                          float(m.group(3) or 0))))
    for m in re.finditer(
            r"place\s*=\s*drik\.Place\('[^']*',\s*([^,]+),\s*([^,]+),\s*([^)]+)\)", text):
        try:
            tokens.append((m.start(), "place", (safe_num(m.group(1)),
                                                safe_num(m.group(2)),
                                                safe_num(m.group(3)))))
        except ValueError:
            pass
    for m in re.finditer(r"place\s*=\s*(\w+)\s*$", text, re.M):
        if m.group(1) in named_places:
            tokens.append((m.start(), "place", named_places[m.group(1)]))
    tokens.sort()
    triples, cur = [], {}
    for pos, kind, val in tokens:
        if kind == "dob" and all(k in cur for k in ("dob", "tob", "place")) \
                and pos - cur["_first"] <= 1200:
            triples.append((cur["dob"], cur["tob"], cur["place"]))
            cur = {}
        cur[kind] = val
        if "_first" not in cur or kind == "dob":
            cur["_first"] = pos
    if all(k in cur for k in ("dob", "tob", "place")):
        triples.append((cur["dob"], cur["tob"], cur["place"]))
    n = 0
    for dob, tob, (lat, lon, tz) in triples:
        n += 1
        add(compute(f"pvr-test-{n:02d}", "PyJHora pvr_tests chart",
                    dob, tob, lat, lon, tz, PVR_SOURCE))

    # 2. KundliVed edge wave 2.
    lmt = lambda lon: lon * 4.0 / 60.0  # local mean time, hours
    EDGE2 = [
        ("calcutta-1935", "Calcutta Time (tzdb does not model)",
         (1935, 6, 15), (10, 0, 0), 22.5726, 88.3639, 5 + 53 / 60 + 20 / 3600),
        ("bombay-1952", "Bombay Time survival (tzdb does not model)",
         (1952, 3, 1), (9, 30, 0), 19.0760, 72.8777, 4 + 51 / 60),
        ("hisar-1943-wartime", "wartime IST +6:30",
         (1943, 9, 10), (7, 45, 0), 29.1492, 75.7217, 6.5),
        ("delhi-1700-lmt", "LMT era (offset = longitude)",
         (1700, 3, 15), (8, 0, 0), 28.6139, 77.2090, lmt(77.2090)),
        ("madras-1880-lmt", "LMT era (offset = longitude)",
         (1880, 7, 4), (6, 15, 0), 13.0827, 80.2707, lmt(80.2707)),
        ("rome-1582-cutover", "Gregorian cutover day",
         (1582, 10, 15), (12, 0, 0), 41.9028, 12.4964, lmt(12.4964)),
        ("athens-1000", "far past (year 1000)",
         (1000, 1, 1), (12, 0, 0), 37.9838, 23.7275, lmt(23.7275)),
        ("delhi-2300", "far future (2300)",
         (2300, 6, 15), (12, 0, 0), 28.6139, 77.2090, 5.5),
        ("svalbard-2015", "high latitude 78N",
         (2015, 1, 15), (12, 0, 0), 78.2232, 15.6267, 1.0),
        ("mcmurdo-2000", "Antarctic / polar night",
         (2000, 6, 21), (0, 0, 0), -77.8419, 166.6863, 12.0),
        ("fiji-antimeridian", "antimeridian (+180)",
         (1999, 12, 31), (23, 59, 0), -16.8500, 179.9833, 12.0),
        ("kiritimati-plus14", "UTC+14 date line",
         (2005, 5, 5), (5, 5, 0), 1.8721, -157.4278, 14.0),
        ("dst-gap-ny-2026", "DST gap wall time (offset as entered)",
         (2026, 3, 8), (2, 30, 0), 40.7128, -74.0060, -5.0),
        ("moon-crossing-second", "Moon sign-crossing second",
         (1996, 5, 29), (16, 59, 37), 29.1492, 75.7217, 5.5),
        ("eclipse-total-2027-luxor", "total solar eclipse 2027",
         (2027, 8, 2), (12, 0, 0), 25.6872, 32.6396, 2.0),
        ("london-1850-lmt", "LMT era (offset = longitude)",
         (1850, 4, 10), (9, 20, 0), 51.5074, -0.1278, lmt(-0.1278)),
        ("paris-1900-lmt", "LMT era (offset = longitude)",
         (1900, 5, 20), (14, 10, 0), 48.8566, 2.3522, lmt(2.3522)),
        ("wellington-1900-lmt", "LMT era (offset = longitude)",
         (1900, 11, 11), (11, 11, 0), -41.2865, 174.7762, lmt(174.7762)),
        ("barrow-2018", "high latitude 71N",
         (2018, 12, 1), (13, 0, 0), 71.2906, -156.7886, -9.0),
        ("ushuaia-1995", "southern high latitude",
         (1995, 6, 21), (10, 30, 0), -54.8019, -68.3030, -3.0),
        ("reykjavik-2024", "high latitude",
         (2024, 2, 29), (23, 59, 0), 64.1466, -21.9426, 0.0),
        ("jaipur-1750-lmt", "LMT era (offset = longitude)",
         (1750, 8, 15), (5, 40, 0), 26.9124, 75.7873, lmt(75.7873)),
        ("beijing-1200-lmt", "LMT era (offset = longitude)",
         (1200, 4, 4), (11, 0, 0), 39.9042, 116.4074, lmt(116.4074)),
        ("cairo-1885-lmt", "LMT era (offset = longitude)",
         (1885, 10, 2), (15, 25, 0), 30.0444, 31.2357, lmt(31.2357)),
        ("sydney-1850-lmt", "LMT era (offset = longitude)",
         (1850, 9, 9), (20, 45, 0), -33.8688, 151.2093, lmt(151.2093)),
        ("newyork-1850-lmt", "LMT era (offset = longitude)",
         (1850, 12, 25), (18, 5, 0), 40.7128, -74.0060, lmt(-74.0060)),
        ("moscow-1900-lmt", "LMT era (offset = longitude)",
         (1900, 2, 14), (7, 35, 0), 55.7558, 37.6173, lmt(37.6173)),
    ]
    for name, cat, dob, tob, lat, lon, tz in EDGE2:
        # The site's input contract is whole-minute UTC offsets (its
        # forms and tz database both work in whole minutes; historical
        # LMT offsets carried seconds). Fixtures therefore use the
        # offset rounded to the minute — the same value the site
        # itself would compute with — and the LMT categories say so.
        tz = round(tz * 60) / 60.0
        if "LMT era" in cat:
            cat = "LMT era (offset = longitude, rounded to the minute)"
        add(compute(name, cat, dob, tob, lat, lon, tz, EDGE2_SOURCE))

    # Sunrise/sunset-exact births for Delhi on the golden date (same
    # construction as the base set's Hisar pair).
    drik.set_ayanamsa_mode("LAHIRI")
    dplace = drik.Place("Delhi", 28.6139, 77.2090, 5.5)
    jd0 = utils.julian_day_number((1996, 5, 29), (0, 0, 0))
    for name, cat, fh in [("sunrise-exact-delhi", "exact sunrise birth",
                           drik.sunrise(jd0, dplace)[0]),
                          ("sunset-exact-delhi", "exact sunset birth",
                           drik.sunset(jd0, dplace)[0])]:
        h = int(fh); mi = int((fh - h) * 60); sec = ((fh - h) * 60 - mi) * 60
        add(compute(name, cat, (1996, 5, 29), (h, mi, round(sec, 1)),
                    28.6139, 77.2090, 5.5, EDGE2_SOURCE))

    with open(REF, "w") as f:
        json.dump({"cases": cases}, f, indent=1)
    print(f"total {len(cases)} cases ({len(added)} added)")


if __name__ == "__main__":
    main()
