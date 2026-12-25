#!/usr/bin/env python3
"""
KundliVed Phase 5 prep — classical Ashtakoota (Gun Milan, 36 points).

Implementation from standard published tables (see phase5-6-research.md
for sourcing / variant notes). Inputs per person: sidereal Moon longitude
(Lahiri). Moon sign, nakshatra (1-27) and pada (1-4) are derived.

Convention used here (IMPORTANT, variants exist):
  - "girl/bride" and "boy/groom" are distinct arguments; Varna, Tara,
    Vashya, Gana and Maitri are NOT symmetric.
  - Varna:  1 if boy's varna rank >= girl's, else 0.
  - Vashya: 5x5 group-pair matrix (jyotipy/standard published matrix);
    Sagittarius/Capricorn split at 15 deg inside the sign.
  - Tara:   classical Muhurta Chintamani rule — inclusive count in each
    direction, tara = ((count-1) % 9)+1; taras 3 (Vipat), 5 (Pratyari),
    7 (Vadha) are inauspicious; 1.5 per auspicious direction.
  - Yoni:   full 14x14 matrix (the matrix also used by PyJHora, sourced
    there from the standard published table).
  - Graha Maitri: 7x7 sign-lord friendship matrix (PyJHora
    raasi_adhipathi_array, values 5/4/3/1/0.5/0).
  - Gana:   matrix [girl][boy], Deva/Manushya/Rakshasa =
    [[6,6,0],[5,6,0],[1,0,6]] (Saravali-style table used by PyJHora).
  - Bhakoota: 0 if sign distance (girl->boy, inclusive) in
    {2,12,5,9,6,8}, else 7; NO cancellation rules applied.
  - Nadi:   0 if same nadi, else 8. Nadi cycle per nakshatra:
    [Aadi,Madhya,Antya,Antya,Madhya,Aadi] repeating every 6.
"""
import swisseph as swe

SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio",
         "Sagittarius","Capricorn","Aquarius","Pisces"]
NAKSHATRAS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra",
    "Punarvasu","Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni",
    "Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula",
    "Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha",
    "Purva Bhadrapada","Uttara Bhadrapada","Revati"]
SIGN_LORDS = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars",
              "Jupiter","Saturn","Saturn","Jupiter"]  # index by sign 0-11
LORD_IDX = {"Sun":0,"Moon":1,"Mars":2,"Mercury":3,"Jupiter":4,"Venus":5,"Saturn":6}

# --- Varna ---
SIGN_VARNA = {  # rank: Brahmin 3? use 4..1 hierarchy Brahmin>Kshatriya>Vaishya>Shudra
    "Cancer":"Brahmin","Scorpio":"Brahmin","Pisces":"Brahmin",
    "Aries":"Kshatriya","Leo":"Kshatriya","Sagittarius":"Kshatriya",
    "Taurus":"Vaishya","Virgo":"Vaishya","Capricorn":"Vaishya",
    "Gemini":"Shudra","Libra":"Shudra","Aquarius":"Shudra"}
VARNA_RANK = {"Brahmin":4,"Kshatriya":3,"Vaishya":2,"Shudra":1}

def varna(girl_sign, boy_sign):
    return 1 if VARNA_RANK[SIGN_VARNA[boy_sign]] >= VARNA_RANK[SIGN_VARNA[girl_sign]] else 0

# --- Vashya ---
VASHYA_WHOLE = {"Aries":"Chatushpada","Taurus":"Chatushpada","Gemini":"Manava",
    "Virgo":"Manava","Libra":"Manava","Aquarius":"Manava","Cancer":"Jalachara",
    "Pisces":"Jalachara","Leo":"Vanachara","Scorpio":"Keeta"}
VASHYA_POINTS = {  # (girl_group, boy_group) — jyotipy published matrix, keyed (bride,groom)
    ("Chatushpada","Chatushpada"):2,("Chatushpada","Manava"):1,("Chatushpada","Jalachara"):1,
    ("Chatushpada","Vanachara"):1.5,("Chatushpada","Keeta"):1,
    ("Manava","Chatushpada"):1,("Manava","Manava"):2,("Manava","Jalachara"):1.5,
    ("Manava","Vanachara"):0,("Manava","Keeta"):1,
    ("Jalachara","Chatushpada"):1,("Jalachara","Manava"):1.5,("Jalachara","Jalachara"):2,
    ("Jalachara","Vanachara"):1,("Jalachara","Keeta"):1,
    ("Vanachara","Chatushpada"):0,("Vanachara","Manava"):0,("Vanachara","Jalachara"):0,
    ("Vanachara","Vanachara"):2,("Vanachara","Keeta"):0,
    ("Keeta","Chatushpada"):1,("Keeta","Manava"):1,("Keeta","Jalachara"):1,
    ("Keeta","Vanachara"):0,("Keeta","Keeta"):2}

def vashya_group(lon):
    sign = SIGNS[int(lon//30)]; deg = lon % 30
    if sign == "Sagittarius": return "Manava" if deg < 15 else "Chatushpada"
    if sign == "Capricorn":   return "Chatushpada" if deg < 15 else "Jalachara"
    return VASHYA_WHOLE[sign]

def vashya(girl_lon, boy_lon):
    return VASHYA_POINTS[(vashya_group(girl_lon), vashya_group(boy_lon))]

# --- Tara (classical: bad taras 3,5,7) ---
def tara(girl_nak, boy_nak):  # nak 1-27
    def tara_no(frm, to):
        count = (to - frm) % 27 + 1
        return ((count - 1) % 9) + 1
    score = 0.0; detail = {}
    for label, t in (("girl->boy", tara_no(girl_nak, boy_nak)),
                     ("boy->girl", tara_no(boy_nak, girl_nak))):
        good = t not in (3, 5, 7)
        detail[label] = (t, good)
        if good: score += 1.5
    return score, detail

# --- Yoni (14x14, standard matrix; animal index per nakshatra 1-27) ---
YONI_OF_NAK = [0,1,2,3,3,4,5,2,5,6,6,7,8,9,8,9,10,10,4,11,12,11,13,0,13,7,1]
YONI_NAMES = ['Horse','Elephant','Sheep','Serpent','Dog','Cat','Rat','Cow',
              'Buffalo','Tiger','Deer','Monkey','Mongoose','Lion']
YONI_ARRAY = [
 [4,2,2,3,2,2,2,1,0,1,1,3,2,1],[2,4,3,3,2,2,2,2,3,1,2,3,2,0],
 [2,3,4,2,1,2,1,3,3,1,2,0,3,1],[3,3,2,4,2,1,1,1,1,2,2,2,0,2],
 [2,2,1,2,4,2,1,2,2,1,0,2,1,1],[2,2,2,1,2,4,0,2,2,1,3,3,2,1],
 [2,2,1,1,1,0,4,2,2,2,2,2,1,2],[1,2,3,1,2,2,2,4,3,0,3,2,2,1],
 [0,3,3,1,2,2,2,3,4,1,2,2,2,1],[1,1,1,2,1,1,2,0,1,4,1,1,2,1],
 [1,2,2,2,0,3,2,3,2,1,4,2,2,1],[3,3,0,2,2,3,2,2,2,1,2,4,3,2],
 [2,2,3,0,1,2,1,2,2,2,2,3,4,2],[1,0,1,2,1,1,2,1,1,1,1,2,2,4]]
def yoni(girl_nak, boy_nak):
    return YONI_ARRAY[YONI_OF_NAK[girl_nak-1]][YONI_OF_NAK[boy_nak-1]]

# --- Graha Maitri (7x7 by sign lord; rows girl lord, cols boy lord, Sun..Saturn order above) ---
MAITRI_ARRAY = [
 [5.0,5.0,5.0,4.0,5.0,0.0,0.0],[5.0,5.0,4.0,1.0,4.0,0.5,0.5],
 [5.0,4.0,5.0,0.5,5.0,3.0,0.5],[4.0,1.0,0.5,5.0,0.5,5.0,4.0],
 [5.0,4.0,5.0,0.5,5.0,0.5,3.0],[0.0,0.5,3.0,5.0,0.5,5.0,5.0],
 [0.0,0.5,0.5,4.0,3.0,5.0,5.0]]
def maitri(girl_sign_idx, boy_sign_idx):
    return MAITRI_ARRAY[LORD_IDX[SIGN_LORDS[girl_sign_idx]]][LORD_IDX[SIGN_LORDS[boy_sign_idx]]]

# --- Gana ---
GANA_OF_NAK = [0,1,2,1,0,1,0,0,2,2,1,1,0,2,0,2,0,2,2,1,1,0,2,2,1,1,0]  # 0 Deva 1 Manushya 2 Rakshasa
GANA_NAMES = ["Deva","Manushya","Rakshasa"]
GANA_ARRAY = [[6,6,0],[5,6,0],[1,0,6]]  # [girl][boy]
def gana(girl_nak, boy_nak):
    return GANA_ARRAY[GANA_OF_NAK[girl_nak-1]][GANA_OF_NAK[boy_nak-1]]

# --- Bhakoota ---
def bhakoota(girl_sign_idx, boy_sign_idx):
    dist = ((boy_sign_idx - girl_sign_idx) % 12) + 1
    return (0 if dist in (2,12,5,9,6,8) else 7), dist

# --- Nadi ---
NADI_CYCLE = [0,1,2,2,1,0]  # 0 Aadi 1 Madhya 2 Antya
NADI_NAMES = ["Aadi","Madhya","Antya"]
def nadi_of(nak): return NADI_CYCLE[(nak-1) % 6]
def nadi(girl_nak, boy_nak):
    return 0 if nadi_of(girl_nak) == nadi_of(boy_nak) else 8

def moon_info(lon):
    sign_idx = int(lon // 30)
    nak = int(lon // (360/27)) + 1
    pada = int((lon % (360/27)) // ((360/27)/4)) + 1
    return sign_idx, SIGNS[sign_idx], nak, NAKSHATRAS[nak-1], pada

def gun_milan(girl_lon, boy_lon):
    """girl = bride, boy = groom. Returns dict with all 8 kootas + total."""
    gs, gsign, gnak, gnakn, gpada = moon_info(girl_lon)
    bs, bsign, bnak, bnakn, bpada = moon_info(boy_lon)
    t_score, t_detail = tara(gnak, bnak)
    b_score, b_dist = bhakoota(gs, bs)
    scores = {
        "Varna (1)": varna(gsign, bsign),
        "Vashya (2)": vashya(girl_lon, boy_lon),
        "Tara (3)": t_score,
        "Yoni (4)": yoni(gnak, bnak),
        "Graha Maitri (5)": maitri(gs, bs),
        "Gana (6)": gana(gnak, bnak),
        "Bhakoota (7)": b_score,
        "Nadi (8)": nadi(gnak, bnak),
    }
    return {
        "girl": {"lon": girl_lon, "sign": gsign, "nakshatra": gnakn, "nak_no": gnak, "pada": gpada,
                 "varna": SIGN_VARNA[gsign], "vashya_group": vashya_group(girl_lon),
                 "yoni": YONI_NAMES[YONI_OF_NAK[gnak-1]], "gana": GANA_NAMES[GANA_OF_NAK[gnak-1]],
                 "nadi": NADI_NAMES[nadi_of(gnak)], "sign_lord": SIGN_LORDS[gs]},
        "boy": {"lon": boy_lon, "sign": bsign, "nakshatra": bnakn, "nak_no": bnak, "pada": bpada,
                "varna": SIGN_VARNA[bsign], "vashya_group": vashya_group(boy_lon),
                "yoni": YONI_NAMES[YONI_OF_NAK[bnak-1]], "gana": GANA_NAMES[GANA_OF_NAK[bnak-1]],
                "nadi": NADI_NAMES[nadi_of(bnak)], "sign_lord": SIGN_LORDS[bs]},
        "tara_detail": t_detail, "bhakoota_distance": b_dist,
        "scores": scores, "total": sum(scores.values()), "max": 36,
    }

def sidereal_moon(year, month, day, hour_ist, minute_ist):
    """IST -> UTC = IST - 5:30. Lahiri."""
    utc_h = hour_ist + minute_ist/60 - 5.5
    jd = swe.julday(year, month, day, utc_h)
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    res, _ = swe.calc_ut(jd, swe.MOON, swe.FLG_SWIEPH | swe.FLG_SIDEREAL)
    return res[0], jd

def show(label, girl_args, boy_args):
    glon, _ = sidereal_moon(*girl_args); blon, _ = sidereal_moon(*boy_args)
    r = gun_milan(glon, blon)
    print(f"\n=== {label} ===")
    for who in ("girl", "boy"):
        p = r[who]
        print(f"{who}: Moon {p['lon']:.4f}  {p['sign']}  {p['nakshatra']} pada {p['pada']} "
              f"(varna {p['varna']}, vashya {p['vashya_group']}, yoni {p['yoni']}, "
              f"gana {p['gana']}, nadi {p['nadi']}, sign lord {p['sign_lord']})")
    print("tara detail:", r["tara_detail"], " bhakoota distance girl->boy:", r["bhakoota_distance"])
    for k, v in r["scores"].items(): print(f"  {k}: {v}")
    print(f"  TOTAL: {r['total']} / 36")
    return r

if __name__ == "__main__":
    # Pair A: golden native as BOY (groom) vs partner as GIRL (bride)
    #   boy:  29 May 1996 16:59 IST Hisar ; girl: 15 Aug 1995 10:30 IST Delhi
    show("Pair A: girl=15 Aug 1995 10:30 IST Delhi, boy=golden 29 May 1996 16:59 IST Hisar",
         (1995, 8, 15, 10, 30), (1996, 5, 29, 16, 59))
    # Pair A reversed (shows asymmetry of Varna/Tara/Vashya/Gana/Maitri)
    show("Pair A reversed: girl=golden, boy=partner",
         (1996, 5, 29, 16, 59), (1995, 8, 15, 10, 30))
    # Pair B (chosen, clearly different nakshatras):
    #   girl: 1 Jan 2000 12:00 IST Delhi ; boy: 14 Feb 1998 08:15 IST Mumbai
    show("Pair B: girl=1 Jan 2000 12:00 IST Delhi, boy=14 Feb 1998 08:15 IST Mumbai",
         (2000, 1, 1, 12, 0), (1998, 2, 14, 8, 15))
