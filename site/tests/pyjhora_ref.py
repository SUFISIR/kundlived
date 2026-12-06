#!/usr/bin/env python3
"""Reference sidereal positions from the PyJHora venv's Swiss Ephemeris
(pyswisseph) — the same engine family PyJHora 5.0.6 uses.

Usage:
  pyjhora_ref.py YEAR MONTH DAY HOUR MINUTE LAT LON     (time in UTC)

Prints a JSON object: absolute sidereal longitudes (Lahiri) for
Sun..Saturn, Rahu (mean node), Ketu, Lagna, plus the ayanamsa.
Used by verify.mjs to cross-check the site's JS calculation layer.
"""
import sys
import json
import swisseph as swe


def main() -> int:
    y, mo, d, h, mi = (int(x) for x in sys.argv[1:6])
    lat, lon = float(sys.argv[6]), float(sys.argv[7])
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    jd = swe.julday(y, mo, d, h + mi / 60.0)
    # PyJHora 5.0.6 PLANET_FLAGS: true (geometric) positions, no
    # gravitational deflection, no nutation — mirrors the site exactly.
    flags = (swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_TRUEPOS
             | swe.FLG_NOGDEFL | swe.FLG_NONUT)
    out = {}
    for name, body in [
        ("Sun", swe.SUN), ("Moon", swe.MOON), ("Mars", swe.MARS),
        ("Mercury", swe.MERCURY), ("Jupiter", swe.JUPITER),
        ("Venus", swe.VENUS), ("Saturn", swe.SATURN),
        ("Rahu", swe.MEAN_NODE),
    ]:
        out[name] = swe.calc_ut(jd, body, flags)[0][0] % 360.0
    out["Ketu"] = (out["Rahu"] + 180.0) % 360.0
    ayan = swe.get_ayanamsa_ut(jd)
    _, ascmc = swe.houses(jd, lat, lon, b"W")
    out["Lagna"] = (ascmc[0] - ayan) % 360.0
    out["ayanamsa"] = ayan
    print(json.dumps(out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
