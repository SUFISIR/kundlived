#!/usr/bin/env python3
"""Stage F oracle: Varshaphal pack from PyJHora 5.0.6 —
tajaka.annual_chart (exact solar return), tajaka.lord_of_the_year (Varshesha),
strength.pancha_vargeeya_bala at PyJHora's approximate annual JD,
mudda.get_dhasa_antardhasa (exact bounds), vratha.tithi_pravesha."""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "research_notes", "kundli-github-upgrade-20261206", "venv", "lib", "python3.12", "site-packages"))
sys.path.insert(0, os.path.expanduser("~/workspace"))
from jhora.panchanga import drik, vratha
from jhora.horoscope.transit import tajaka
from jhora.horoscope.chart import strength
from jhora.horoscope.dhasa.annual import mudda
from jhora import utils, const

CHARTS = [
    ("golden", (1996, 5, 29), (16, 59, 0), drik.Place("Hisar", 29.1492, 75.7217, 5.5)),
    ("delhi2000", (2000, 1, 15), (10, 30, 0), drik.Place("Delhi", 28.6139, 77.2090, 5.5)),
    ("london85", (1985, 7, 4), (23, 45, 0), drik.Place("London", 51.5074, -0.1278, 1.0)),
]
out = {"charts": []}
for name, dob, tob, place in CHARTS:
    drik.set_ayanamsa_mode("LAHIRI")
    jd_local = utils.julian_day_number(dob, tob)
    rec = {"name": name, "dob": dob, "tob": tob, "lat": place.latitude, "lon": place.longitude,
           "tz": place.timezone, "jdUt": jd_local - place.timezone / 24.0, "years": []}
    for C in [0, 9, 29]:
        yr = {"completed": C}
        cht, dt = tajaka.annual_chart(jd_local, place, years=C + 1)
        (yy, mm, dd), fh = dt
        hp = [int(x) for x in str(fh).split(":")]
        yr["returnJdUt"] = utils.julian_day_number((yy, mm, dd), (hp[0], hp[1], hp[2])) - place.timezone / 24.0
        yr["annual"] = [{"id": p[0], "sign": p[1][0], "deg": p[1][1]} for p in cht]
        try:
            yr["varshesha"] = tajaka.lord_of_the_year(jd_local, place, C)
        except Exception as e:
            yr["varshesha"] = "PYJHORA_ERROR: " + str(e)[:60]
        jd_approx = jd_local + C * const.sidereal_year
        yr["pvb"] = {str(k): v for k, v in strength.pancha_vargeeya_bala(jd_approx, place).items()}
        mrows = mudda.get_dhasa_antardhasa(dob, tob, place, years=C + 1, dhasa_level_index=1)
        yr["mudda"] = [{"lords": list(x[0]),
                        "startJd": utils.julian_day_number(x[1][:3], (x[1][3], 0, 0)) - place.timezone / 24.0,
                        "years": x[2]} for x in mrows]
        tp = vratha.tithi_pravesha(drik.Date(*dob), tob, place, year_number=dob[0] + C)
        yr["tithiPravesha"] = [{"date": list(t[0]), "tithiStartHrs": t[1], "tithiEndHrs": t[2], "tag": t[3]} for t in tp]
        rec["years"].append(yr)
        print(name, C, "varshesha", yr["varshesha"], "tp", yr["tithiPravesha"], "mudda0", yr["mudda"][0]["lords"])
    out["charts"].append(rec)
path = os.path.join(os.path.dirname(__file__), "..", "tests", "reference-stageF.json")
with open(os.path.abspath(path), "w") as f:
    json.dump(out, f, indent=1)
print("wrote", os.path.abspath(path))
