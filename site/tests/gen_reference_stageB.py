#!/usr/bin/env python3
"""Generate PyJHora 5.0.6 reference values for Stage B (full vargas +
Bhava Chalit). Run with the PyJHora venv python:
  venv/bin/python tests/gen_reference_stageB.py
Writes tests/reference-stageB.json.

Vargas: charts.divisional_positions_from_rasi_positions with default
chart methods (Traditional Parasara for every new factor). Bhava
Chalit: charts.bhava_chart with the default bhaava_madhya_method
(1 = KN Rao: cusp = lagna longitude + 30h, house = cusp +/- 15 deg).
"""
import json
import os
import sys

from jhora import const, utils  # noqa: E402
from jhora.horoscope.chart import charts  # noqa: E402
from jhora.panchanga import drik  # noqa: E402
import swisseph as swe  # noqa: E402

PLANET_FLAGS = (swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_TRUEPOS
                | swe.FLG_NOGDEFL | swe.FLG_NONUT | swe.FLG_SPEED)
BODIES = [swe.SUN, swe.MOON, swe.MARS, swe.MERCURY, swe.JUPITER,
          swe.VENUS, swe.SATURN, swe.MEAN_NODE]


def mean_node_positions(jd_local, place):
    """Rasi positions [[planet, (sign, deg_in_sign)], ...] with 'L' first
    and the MEAN node — same construction as gen_reference_stageA.py."""
    tz = place.timezone
    jd_ut = jd_local - tz / 24.0
    swe.set_sid_mode(swe.SIDM_LAHIRI, 0, 0)
    asc = drik.ascendant(jd_local, place)
    pos = [["L", (int(asc[0]), float(asc[1]))]]
    rahu = None
    for pid, body in enumerate(BODIES):
        lon = swe.calc_ut(jd_ut, body, PLANET_FLAGS)[0][0] % 360.0
        if pid == 7:
            rahu = lon
        pos.append([pid, (int(lon // 30), lon % 30.0)])
    ketu = (rahu + 180.0) % 360.0
    pos.append([8, (int(ketu // 30), ketu % 30.0)])
    return pos

FACTORS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 24, 27, 30, 40, 45, 60]

CHARTS = [
    {"label": "golden-hisar-1996", "dob": (1996, 5, 29), "tob": (16, 59, 0),
     "place": ("Hisar", 29.1492, 75.7217, 5.5),
     "input": {"year": 1996, "month": 5, "day": 29, "hour": 16, "minute": 59,
               "tzOffsetMinutes": 330, "lat": 29.1492, "lon": 75.7217}},
    {"label": "sanity-2000-london", "dob": (2000, 1, 15), "tob": (8, 30, 0),
     "place": ("London", 51.5074, -0.1278, 0.0),
     "input": {"year": 2000, "month": 1, "day": 15, "hour": 8, "minute": 30,
               "tzOffsetMinutes": 0, "lat": 51.5074, "lon": -0.1278}},
    {"label": "sanity-1985-chennai", "dob": (1985, 11, 2), "tob": (23, 45, 0),
     "place": ("Chennai", 13.0827, 80.2707, 5.5),
     "input": {"year": 1985, "month": 11, "day": 2, "hour": 23, "minute": 45,
               "tzOffsetMinutes": 330, "lat": 13.0827, "lon": 80.2707}},
    {"label": "sanity-1975-delhi", "dob": (1975, 6, 30), "tob": (5, 5, 0),
     "place": ("Delhi", 28.6139, 77.2090, 5.5),
     "input": {"year": 1975, "month": 6, "day": 30, "hour": 5, "minute": 5,
               "tzOffsetMinutes": 330, "lat": 28.6139, "lon": 77.2090}},
]


def main():
    drik.set_ayanamsa_mode("LAHIRI")
    out = {"charts": []}
    for c in CHARTS:
        place = drik.Place(*c["place"])
        jd = utils.julian_day_number(c["dob"], c["tob"])
        pos = mean_node_positions(jd, place)
        entry = {"label": c["label"], "input": c["input"], "vargas": {}, "bhavaChalit": None}
        for f in FACTORS:
            dp = charts.divisional_positions_from_rasi_positions(pos, f)
            entry["vargas"][str(f)] = [[p if isinstance(p, str) else int(p), int(s), round(float(lon), 4)]
                                       for p, (s, lon) in dp]
        # Bhava Chalit (default method 1, KN Rao)
        bc = charts.bhava_chart(jd, place)
        houses = []
        for rasi, (start, cusp, end), planets in bc:
            houses.append({"rasi": int(rasi), "start": round(float(start), 4),
                           "cusp": round(float(cusp), 4), "end": round(float(end), 4),
                           "planets": [p if isinstance(p, str) else int(p) for p in planets]})
        entry["bhavaChalit"] = houses
        out["charts"].append(entry)
    path = os.path.join(os.path.dirname(__file__), "reference-stageB.json")
    with open(path, "w") as fh:
        json.dump(out, fh)
    print("WROTE", path)


if __name__ == "__main__":
    main()
