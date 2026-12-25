"""
KundliVed API — Gun Milan mirror for POST /api/milan.
Port of engine-test/gun_milan.py (the same tables the on-device
site/js/matching.js uses; cross-checked against PyJHora and jyotipy).
This endpoint is only a cross-check mirror — the site computes Milan
on-device first. Moon longitudes come from Swiss Ephemeris 3
(pyswisseph3, built-in DE441 ephemeris, 1200–2400; no Moshier
fallback — out-of-range dates raise swisseph3.Error, mapped to 422
by api/main.py).
"""
import swisseph3 as swe

SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"]
SIGN_LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
LORD_IDX = {"Sun": 0, "Moon": 1, "Mars": 2, "Mercury": 3, "Jupiter": 4, "Venus": 5, "Saturn": 6}
SIGN_VARNA = {"Cancer": "Brahmin", "Scorpio": "Brahmin", "Pisces": "Brahmin", "Aries": "Kshatriya", "Leo": "Kshatriya", "Sagittarius": "Kshatriya", "Taurus": "Vaishya", "Virgo": "Vaishya", "Capricorn": "Vaishya", "Gemini": "Shudra", "Libra": "Shudra", "Aquarius": "Shudra"}
VARNA_RANK = {"Brahmin": 4, "Kshatriya": 3, "Vaishya": 2, "Shudra": 1}
VASHYA_WHOLE = {"Aries": "Chatushpada", "Taurus": "Chatushpada", "Gemini": "Manava", "Virgo": "Manava", "Libra": "Manava", "Aquarius": "Manava", "Cancer": "Jalachara", "Pisces": "Jalachara", "Leo": "Vanachara", "Scorpio": "Keeta"}
VASHYA_POINTS = {
    ("Chatushpada", "Chatushpada"): 2, ("Chatushpada", "Manava"): 1, ("Chatushpada", "Jalachara"): 1, ("Chatushpada", "Vanachara"): 1.5, ("Chatushpada", "Keeta"): 1,
    ("Manava", "Chatushpada"): 1, ("Manava", "Manava"): 2, ("Manava", "Jalachara"): 1.5, ("Manava", "Vanachara"): 0, ("Manava", "Keeta"): 1,
    ("Jalachara", "Chatushpada"): 1, ("Jalachara", "Manava"): 1.5, ("Jalachara", "Jalachara"): 2, ("Jalachara", "Vanachara"): 1, ("Jalachara", "Keeta"): 1,
    ("Vanachara", "Chatushpada"): 0, ("Vanachara", "Manava"): 0, ("Vanachara", "Jalachara"): 0, ("Vanachara", "Vanachara"): 2, ("Vanachara", "Keeta"): 0,
    ("Keeta", "Chatushpada"): 1, ("Keeta", "Manava"): 1, ("Keeta", "Jalachara"): 1, ("Keeta", "Vanachara"): 0, ("Keeta", "Keeta"): 2,
}
YONI_OF_NAK = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1]
YONI_NAMES = ["Horse", "Elephant", "Sheep", "Serpent", "Dog", "Cat", "Rat", "Cow", "Buffalo", "Tiger", "Deer", "Monkey", "Mongoose", "Lion"]
YONI_ARRAY = [
    [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 1, 3, 2, 1], [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
    [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1], [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
    [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1], [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
    [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2], [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
    [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1], [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
    [1, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1], [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
    [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2], [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4]]
MAITRI_ARRAY = [
    [5.0, 5.0, 5.0, 4.0, 5.0, 0.0, 0.0], [5.0, 5.0, 4.0, 1.0, 4.0, 0.5, 0.5],
    [5.0, 4.0, 5.0, 0.5, 5.0, 3.0, 0.5], [4.0, 1.0, 0.5, 5.0, 0.5, 5.0, 4.0],
    [5.0, 4.0, 5.0, 0.5, 5.0, 0.5, 3.0], [0.0, 0.5, 3.0, 5.0, 0.5, 5.0, 5.0],
    [0.0, 0.5, 0.5, 4.0, 3.0, 5.0, 5.0]]
GANA_OF_NAK = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0]
GANA_NAMES = ["Deva", "Manushya", "Rakshasa"]
GANA_ARRAY = [[6, 6, 0], [5, 6, 0], [1, 0, 6]]
NADI_CYCLE = [0, 1, 2, 2, 1, 0]
NADI_NAMES = ["Aadi", "Madhya", "Antya"]


def _vashya_group(lon):
    sign = SIGNS[int(lon // 30)]
    deg = lon % 30
    if sign == "Sagittarius":
        return "Manava" if deg < 15 else "Chatushpada"
    if sign == "Capricorn":
        return "Chatushpada" if deg < 15 else "Jalachara"
    return VASHYA_WHOLE[sign]


def _moon_info(lon):
    sign_idx = int(lon // 30)
    nak = int(lon // (360 / 27)) + 1
    pada = int((lon % (360 / 27)) // ((360 / 27) / 4)) + 1
    return sign_idx, SIGNS[sign_idx], nak, NAKSHATRAS[nak - 1], pada


def gun_milan(girl_lon, boy_lon):
    gs, gsign, gnak, gnakn, gpada = _moon_info(girl_lon)
    bs, bsign, bnak, bnakn, bpada = _moon_info(boy_lon)

    varna = 1 if VARNA_RANK[SIGN_VARNA[bsign]] >= VARNA_RANK[SIGN_VARNA[gsign]] else 0
    vashya = VASHYA_POINTS[(_vashya_group(girl_lon), _vashya_group(boy_lon))]

    def tara_num(frm, to):
        count = (to - frm) % 27 + 1
        return ((count - 1) % 9) + 1
    t_gb, t_bg = tara_num(gnak, bnak), tara_num(bnak, gnak)
    tara = (1.5 if t_gb not in (3, 5, 7) else 0) + (1.5 if t_bg not in (3, 5, 7) else 0)
    yoni = YONI_ARRAY[YONI_OF_NAK[gnak - 1]][YONI_OF_NAK[bnak - 1]]
    maitri = MAITRI_ARRAY[LORD_IDX[SIGN_LORDS[gs]]][LORD_IDX[SIGN_LORDS[bs]]]
    gana = GANA_ARRAY[GANA_OF_NAK[gnak - 1]][GANA_OF_NAK[bnak - 1]]
    dist = ((bs - gs) % 12) + 1
    bhakoota = 0 if dist in (2, 12, 5, 9, 6, 8) else 7
    nadi = 0 if NADI_CYCLE[(gnak - 1) % 6] == NADI_CYCLE[(bnak - 1) % 6] else 8
    scores = [
        {"name": "Varna", "max": 1, "score": varna},
        {"name": "Vashya", "max": 2, "score": vashya},
        {"name": "Tara", "max": 3, "score": tara},
        {"name": "Yoni", "max": 4, "score": yoni},
        {"name": "Graha Maitri", "max": 5, "score": maitri},
        {"name": "Gana", "max": 6, "score": gana},
        {"name": "Bhakoota", "max": 7, "score": bhakoota},
        {"name": "Nadi", "max": 8, "score": nadi},
    ]
    return {
        "girl": {"lon": girl_lon, "sign": gsign, "nakshatra": gnakn, "pada": gpada},
        "boy": {"lon": boy_lon, "sign": bsign, "nakshatra": bnakn, "pada": bpada},
        "scores": scores, "total": sum(s["score"] for s in scores), "max": 36,
    }


def sidereal_moon(year, month, day, hour, minute, tz_offset_minutes):
    utc_hour = hour + minute / 60.0 - tz_offset_minutes / 60.0
    jd = swe.julday(year, month, day, utc_hour)
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    res = swe.calc_ut(jd, swe.MOON, swe.FLG_SWIEPH | swe.FLG_SIDEREAL)
    return res[0][0]
