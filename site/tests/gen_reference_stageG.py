#!/usr/bin/env python3
"""Stage G oracle: upagrahas, special lagnas, sahams from PyJHora 5.0.6.
Eclipses are verified separately against the NASA published canon in
verify-stageG.mjs (no PyJHora oracle needed for those)."""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "research_notes", "kundli-github-upgrade-20261206", "venv", "lib", "python3.12", "site-packages"))
sys.path.insert(0, os.path.expanduser("~/workspace"))
from jhora.panchanga import drik
from jhora.horoscope.chart import charts
from jhora import utils

CHARTS = [
    ("golden", (1996, 5, 29), (16, 59, 0), drik.Place("Hisar", 29.1492, 75.7217, 5.5)),
    ("delhi2000", (2000, 1, 15), (10, 30, 0), drik.Place("Delhi", 28.6139, 77.2090, 5.5)),
    ("london85", (1985, 7, 4), (23, 45, 0), drik.Place("London", 51.5074, -0.1278, 1.0)),
]
SOLAR = ["dhuma", "vyatipaata", "parivesha", "indrachaapa", "upaketu"]
out = {"charts": []}
for name, dob, tob, place in CHARTS:
    drik.set_ayanamsa_mode("LAHIRI")
    jd_local = utils.julian_day_number(dob, tob)
    rec = {"name": name, "dob": dob, "tob": tob, "lat": place.latitude, "lon": place.longitude,
           "tz": place.timezone, "jdUt": jd_local - place.timezone / 24.0}
    pp = charts.rasi_chart(jd_local, place)
    sun_abs = pp[1][1][0] * 30 + pp[1][1][1]
    rec["solarUpagrahas"] = {}
    for u in SOLAR:
        s, d = drik.solar_upagraha_longitudes(sun_abs, u)
        rec["solarUpagrahas"][u] = s * 30 + d
    rec["timeUpagrahas"] = {}
    for nm, fn in [("kaala", drik.kaala_longitude), ("mrityu", drik.mrityu_longitude),
                   ("arthaPraharaka", drik.artha_praharaka_longitude), ("yamaGhantaka", drik.yama_ghantaka_longitude),
                   ("gulika", drik.gulika_longitude), ("maandi", drik.maandi_longitude)]:
        s, d = fn(drik.Date(*dob), tob, place)
        rec["timeUpagrahas"][nm] = s * 30 + d
    rec["specialLagnas"] = {}
    for nm, fn in [("bhava", drik.bhava_lagna), ("hora", drik.hora_lagna), ("ghati", drik.ghati_lagna),
                   ("vighati", drik.vighati_lagna), ("pranapada", drik.pranapada_lagna),
                   ("indu", drik.indu_lagna), ("kunda", drik.kunda_lagna),
                   ("bhriguBindu", drik.bhrigu_bindhu_lagna), ("sree", drik.sree_lagna)]:
        s, d = fn(jd_local, place)
        rec["specialLagnas"][nm] = s * 30 + d
    sah = charts.saham_longitudes(dob, tob, place)
    rec["sahams"] = {row[0]: row[1][0] * 30 + row[1][1] for row in sah}
    out["charts"].append(rec)
    print(name, "gulika", rec["timeUpagrahas"]["gulika"], "sree", rec["specialLagnas"]["sree"], "punya", rec["sahams"].get("Pn"))
path = os.path.join(os.path.dirname(__file__), "..", "tests", "reference-stageG.json")
with open(os.path.abspath(path), "w") as f:
    json.dump(out, f, indent=1)
print("wrote", os.path.abspath(path))
