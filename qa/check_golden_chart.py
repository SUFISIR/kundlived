#!/usr/bin/env python3
"""Golden-chart QA check for the Kundli website project (Phase 0 gate).

Recomputes the golden chart (29 May 1996, 16:59 IST, Hisar) with the
reference engine — PyJHora 5.0.6 on Swiss Ephemeris, Lahiri ayanamsa —
and asserts every frozen value in golden-chart.json:

  * D1 sign + degree for Lagna and all 9 grahas   (tolerance 0.01 deg)
  * Rahu/Ketu use the MEAN node (site default convention). PyJHora's
    chart API returns the true node, so the nodes are taken from
    pyswisseph's MEAN_NODE with the Lahiri ayanamsa — the benchmark of
    2026-12-06 verified this equals PyJHora's mean node (170.714 deg).
  * Sarvashtakavarga row and total                (exact)
  * Shadbala total rupas                          (tolerance 0.01)
  * Jupiter-Venus Vimshottari antardasha dates    (exact)

Run with the pinned research venv:
  ~/workspace/research_notes/kundli-github-upgrade-20261206/venv/bin/python check_golden_chart.py

Prints PASS/FAIL per item and exits 0 only if everything passes.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "golden-chart.json")) as f:
    GOLDEN = json.load(f)

from jhora.panchanga import drik
from jhora import utils
from jhora.horoscope.chart import charts, strength, ashtakavarga
from jhora.horoscope.dhasa.graha import vimsottari
import swisseph as swe

SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
         "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
PLANET_IDS = {"Sun": 0, "Moon": 1, "Mars": 2, "Mercury": 3,
              "Jupiter": 4, "Venus": 5, "Saturn": 6}
SHADBALA_ORDER = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]

results = []  # (item, ok, detail)


def check(item, ok, detail=""):
    results.append((item, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'}  {item}" + (f"  — {detail}" if detail else ""))


def main():
    drik.set_ayanamsa_mode("LAHIRI")
    place = drik.Place("Hisar", 29.1492, 75.7217, 5.5)
    dob, tob = (1996, 5, 29), (16, 59, 0)
    jd = utils.julian_day_number(dob, tob)
    tol = GOLDEN["tolerances"]["positions_deg"]

    # ---- D1 positions (PyJHora rasi chart) ----
    pos = {p: (s, lon) for p, (s, lon) in charts.rasi_chart(jd, place)}
    computed = {"Lagna": pos["L"]}
    for name, pid in PLANET_IDS.items():
        computed[name] = pos[pid]

    # ---- Nodes: MEAN node via pyswisseph (site default convention) ----
    jd_ut = swe.julday(1996, 5, 29, 11 + 29 / 60.0)  # 16:59 IST = 11:29 UTC
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    aya = swe.get_ayanamsa_ut(jd_ut)
    rahu_abs = (swe.calc_ut(jd_ut, swe.MEAN_NODE)[0][0] - aya) % 360
    ketu_abs = (rahu_abs + 180) % 360
    computed["Rahu"] = (int(rahu_abs // 30), rahu_abs % 30)
    computed["Ketu"] = (int(ketu_abs // 30), ketu_abs % 30)

    for name, g in GOLDEN["d1_positions"].items():
        if name == "note":
            continue
        sign_idx, deg = computed[name]
        got_sign = SIGNS[sign_idx]
        diff = abs(deg - g["degree"])
        check(f"D1 {name}: {g['sign']} {g['degree']:.3f}",
              got_sign == g["sign"] and diff <= tol,
              f"got {got_sign} {deg:.4f} (diff {diff:.4f} deg)")

    # ---- Ashtakavarga SAV (exact) ----
    hpl = utils.get_house_planet_list_from_planet_positions(charts.rasi_chart(jd, place))
    av = ashtakavarga.get_ashtaka_varga(hpl)
    sav = av[1]
    g_sav = GOLDEN["ashtakavarga_sav"]
    check("SAV row exact", list(sav) == g_sav["row"], f"got {list(sav)}")
    check("SAV total = 337", sum(sav) == g_sav["total"], f"got {sum(sav)}")

    # ---- Shadbala total rupas ----
    rupas = strength.shad_bala(jd, place)[7]  # order Sun..Saturn
    stol = GOLDEN["tolerances"]["shadbala_rupas"]
    for i, name in enumerate(SHADBALA_ORDER):
        g = GOLDEN["shadbala_rupas"][name]
        diff = abs(rupas[i] - g)
        check(f"Shadbala {name}: {g} rupas", diff <= stol,
              f"got {rupas[i]:.4f} (diff {diff:.4f})")

    # ---- Vimshottari: Jupiter-Venus antardasha dates (exact) ----
    # return value: (seed_info, [antardasha entries])
    entries = vimsottari.get_dhasa_antardhasa(dob, tob, place)[1]
    # entries: [[md_lord, ad_lord], [year, month, day, hour], duration]
    # PyJHora ids: 4 = Jupiter, 5 = Venus, 0 = Sun
    idx = next(i for i, e in enumerate(entries) if list(e[0]) == [4, 5])
    start = tuple(int(x) for x in entries[idx][1][:3])
    end = tuple(int(x) for x in entries[idx + 1][1][:3])  # next AD (Jupiter-Sun) start
    g_ad = GOLDEN["vimshottari"]["jupiter_venus_antardasha"]
    gs = tuple(int(x) for x in g_ad["start"].split("-"))
    ge = tuple(int(x) for x in g_ad["end"].split("-"))
    check("Vimshottari Jupiter-Venus start 2025-10-14", start == gs,
          f"got {start[0]}-{start[1]:02d}-{start[2]:02d}")
    check("Vimshottari Jupiter-Venus end 2028-06-12", end == ge,
          f"got {end[0]}-{end[1]:02d}-{end[2]:02d}")

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n{passed}/{len(results)} checks passed")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
