#!/usr/bin/env python3
"""
KundliVed Phase 5 prep — KP (Krishnamurti) verification for the golden chart.
Golden chart: 29 May 1996, 16:59 IST, Hisar (29.1492 N, 75.7217 E).
Uses pyswisseph SIDM_KRISHNAMURTI + Placidus cusps, and computes
star/sub lords by the standard Vimshottari-proportional subdivision.
Cross-checks sub-lords against PyJHora (utils.kp_lords_for_longitude and
const.prasna_kp_249_dict). kpastro is NOT installed in either venv
(checked pip list 2026-12-06) — this script records that plainly.
"""
import swisseph as swe

LAT, LON = 29.1492, 75.7217
JD = swe.julday(1996, 5, 29, 16 + 59/60 - 5.5)  # IST -> UTC
PLANETS = [("Sun", swe.SUN), ("Moon", swe.MOON), ("Mars", swe.MARS),
           ("Mercury", swe.MERCURY), ("Jupiter", swe.JUPITER),
           ("Venus", swe.VENUS), ("Saturn", swe.SATURN),
           ("Rahu (mean node)", swe.MEAN_NODE)]
SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio",
         "Sagittarius","Capricorn","Aquarius","Pisces"]
NAK = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu",
       "Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni","Hasta",
       "Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","Purva Ashadha",
       "Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada",
       "Uttara Bhadrapada","Revati"]
# Vimshottari order starting from Ketu; years total 120
VIM_ORDER = ["Ketu","Venus","Sun","Moon","Mars","Rahu","Jupiter","Saturn","Mercury"]
VIM_YEARS = {"Ketu":7,"Venus":20,"Sun":6,"Moon":10,"Mars":7,"Rahu":18,
             "Jupiter":16,"Saturn":19,"Mercury":17}
SIGN_LORD_NAME = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars",
                  "Jupiter","Saturn","Saturn","Jupiter"]

def star_sub(lon):
    """Return (nakshatra name, star lord, sub lord) by proportional division."""
    nak_idx = int(lon // (360/27))
    off = lon - nak_idx * (360/27)          # 0 .. 13.3333 deg
    star = VIM_ORDER[nak_idx % 9]
    # sub divisions start at the star lord, widths = years/120 * nakshatra span
    pos = VIM_ORDER.index(star)
    acc = 0.0
    for i in range(9):
        lord = VIM_ORDER[(pos + i) % 9]
        width = VIM_YEARS[lord] / 120 * (360/27)
        if off < acc + width or i == 8:
            return NAK[nak_idx], star, lord
        acc += width

def fmt(lon):
    s = int(lon // 30); d = lon % 30
    return f"{SIGNS[s]} {int(d):02d}°{int((d%1)*60):02d}'"

def main():
    print(f"JD (UT) = {JD}")
    for mode, name in ((swe.SIDM_KRISHNAMURTI, "KP (SIDM_KRISHNAMURTI)"),
                       (swe.SIDM_KRISHNAMURTI_VP291, "KP VP291 (SIDM_KRISHNAMURTI_VP291)"),
                       (swe.SIDM_LAHIRI, "Lahiri")):
        swe.set_sid_mode(mode)
        print(f"Ayanamsa {name}: {swe.get_ayanamsa_ut(JD):.6f}")

    swe.set_sid_mode(swe.SIDM_KRISHNAMURTI)
    flags = swe.FLG_SWIEPH | swe.FLG_SIDEREAL
    print("\n--- Planets (KP ayanamsa) ---")
    print(f"{'Planet':18s} {'Longitude':22s} {'Nakshatra':16s} {'Star lord':10s} {'Sub lord':10s}")
    planet_lons = {}
    for name, pid in PLANETS:
        res, _ = swe.calc_ut(JD, pid, flags)
        lon = res[0]; planet_lons[name] = lon
        nak, star, sub = star_sub(lon)
        print(f"{name:18s} {fmt(lon):22s} {nak:16s} {star:10s} {sub:10s}")
    # Ketu = Rahu + 180
    ketu_lon = (planet_lons["Rahu (mean node)"] + 180) % 360
    nak, star, sub = star_sub(ketu_lon)
    print(f"{'Ketu (derived)':18s} {fmt(ketu_lon):22s} {nak:16s} {star:10s} {sub:10s}")
    planet_lons["Ketu (derived)"] = ketu_lon

    print("\n--- Cusps (Placidus, KP ayanamsa, swe.houses_ex) ---")
    cusps, ascmc = swe.houses_ex(JD, LAT, LON, b'P', flags)
    cusp_lons = {}
    for i, lon in enumerate(cusps, start=1):
        nak, star, sub = star_sub(lon)
        cusp_lons[f"Cusp {i}"] = lon
        print(f"Cusp {i:2d}           {fmt(lon):22s} {nak:16s} {star:10s} {sub:10s}")
    print(f"Ascendant (ascmc[0]) {fmt(ascmc[0])}  MC {fmt(ascmc[1])}")

    # --- Cross-check vs PyJHora ---
    print("\n--- Cross-check vs PyJHora kp_lords_for_longitude (on KP longitudes) ---")
    try:
        from jhora import utils as jutils
        from jhora import const as jconst
        # PyJHora planet ids: 0 Sun 1 Moon 2 Mars 3 Mercury 4 Jupiter 5 Venus 6 Saturn 7 Rahu 8 Ketu
        id2name = {v: k for k, v in jconst._planet_names.items()} if hasattr(jconst, "_planet_names") else {}
        print("PyJHora vimsottari_adhipati_list:", jconst.vimsottari_adhipati_list)
        agree = disagree = 0
        for name, lon in list(planet_lons.items()) + list(cusp_lons.items()):
            out = jutils.kp_lords_for_longitude(name, lon, include_sign_lord=True)
            vals = out[name]  # [kp_index, sign_lord_id, star_id, sub_id, ...]
            # map ids to names via const planet lists if available
            star_id, sub_id = vals[2], vals[3]
            # PyJHora ids follow: 0 Sun,1 Moon,2 Mars,3 Mercury,4 Jupiter,5 Venus,6 Saturn,7 Rahu,8 Ketu
            idname = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"]
            _, my_star, my_sub = star_sub(lon)
            ok = (idname[star_id] == my_star and idname[sub_id] == my_sub)
            agree += ok; disagree += (not ok)
            print(f"{name:18s} mine star/sub {my_star}/{my_sub}  PyJHora {idname[star_id]}/{idname[sub_id]}  {'AGREE' if ok else 'DIFFER'}  kp_index={vals[0]}")
        print(f"PyJHora kp_lords: agree {agree}, differ {disagree}")
        print("\n--- Cross-check vs PyJHora prasna_kp_249_dict (sign/star/sub per 249 division) ---")
        agree = disagree = 0
        for name, lon in list(planet_lons.items()) + list(cusp_lons.items()):
            det = jutils.get_KP_details_from_planet_longitude(lon)
            # det: {kp_no: [rasi, nak, start, end, sign_lord_id, star_id, sub_id]}
            (kp_no, v), = det.items()
            idname = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"]
            _, my_star, my_sub = star_sub(lon)
            ok = (idname[v[5]] == my_star and idname[v[6]] == my_sub)
            agree += ok; disagree += (not ok)
            print(f"{name:18s} kp_no {kp_no:3d}  mine {my_star}/{my_sub}  dict {idname[v[5]]}/{idname[v[6]]}  {'AGREE' if ok else 'DIFFER'}")
        print(f"PyJHora 249 dict: agree {agree}, differ {disagree}")
    except Exception as e:
        print("PyJHora cross-check failed:", repr(e))

if __name__ == "__main__":
    main()
