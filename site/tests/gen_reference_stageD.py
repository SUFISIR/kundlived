#!/usr/bin/env python3
"""Stage D oracle: Yogini, Chara (KN Rao default), Kalachakra (Raghavacharya
default), Sudarshana — maha-level periods with exact JD bounds from PyJHora,
plus Argala occupant sets (house.get_argala)."""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "research_notes", "kundli-github-upgrade-20261206", "venv", "lib", "python3.12", "site-packages"))
sys.path.insert(0, os.path.expanduser("~/workspace"))
from jhora.panchanga import drik
from jhora.horoscope.dhasa.graha import yogini
from jhora.horoscope.dhasa.raasi import chara, kalachakra
from jhora.horoscope.dhasa import sudharsana_chakra
from jhora.horoscope.chart import house as housemod
from jhora import utils, const

CHARTS = [
    ("golden", (1996, 5, 29), (16, 59, 0), drik.Place("Hisar", 29.1492, 75.7217, 5.5)),
    ("delhi2000", (2000, 1, 15), (10, 30, 0), drik.Place("Delhi", 28.6139, 77.2090, 5.5)),
    ("london85", (1985, 7, 4), (23, 45, 0), drik.Place("London", 51.5074, -0.1278, 1.0)),
    ("ny1990", (1990, 11, 2), (3, 15, 0), drik.Place("New York", 40.7128, -74.0060, -5.0)),
]
out = {"charts": []}
for name, dob, tob, place in CHARTS:
    drik.set_ayanamsa_mode("LAHIRI")
    rec = {"name": name, "dob": dob, "tob": tob,
           "lat": place.latitude, "lon": place.longitude, "tz": place.timezone}
    jd_local = utils.julian_day_number(dob, tob)
    rec["jdUt"] = jd_local - place.timezone / 24.0

    def rows(fn, **kw):
        r = fn(dob, tob, place, dhasa_level_index=1, return_exact_bounds=True, **kw)
        return [{"lords": list(x[0]), "startJd": x[1], "endJd": x[2], "years": x[3]} for x in r]

    rec["yogini"] = rows(yogini.get_dhasa_antardhasa)
    rec["chara"] = rows(chara.get_dhasa_antardhasa)
    rec["kalachakra"] = rows(kalachakra.get_dhasa_antardhasa)
    sud_raw = sudharsana_chakra.get_dhasa_antardhasa(dob, tob, place, dhasa_level_index=1)[:14]
    rec["sudarshana"] = [{"lords": list(x[0][0]) if isinstance(x[0], (list, tuple)) and x[0] and isinstance(x[0][0], (list, tuple)) else list(x[0]),
                          "startJd": utils.julian_day_number(x[1][:3], (x[1][3], 0, 0)) - place.timezone / 24.0,
                          "years": x[2]} for x in sud_raw]
    # Argala: build house_to_planet strings like PyJHora examples
    pp = __import__("jhora.horoscope.chart.charts", fromlist=["rasi_chart"]).rasi_chart(jd_local, place)
    h_to_p = [""] * 12
    for pid, (sign, deg) in [(p[0], p[1]) for p in pp]:
        label = "L" if pid == "L" else str(pid)
        h_to_p[sign] = (h_to_p[sign] + "/" + label) if h_to_p[sign] else label
    arg, vir = housemod.get_argala(h_to_p)
    rec["argala"] = arg
    rec["virodhargala"] = vir
    out["charts"].append(rec)
    print(name, "yogini0", rec["yogini"][0], "chara0", rec["chara"][0], "kc0", rec["kalachakra"][0])

path = os.path.join(os.path.dirname(__file__), "..", "tests", "reference-stageD.json")
with open(os.path.abspath(path), "w") as f:
    json.dump(out, f, indent=1)
print("wrote", os.path.abspath(path))
