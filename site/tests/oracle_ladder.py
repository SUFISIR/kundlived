#!/usr/bin/env python3
"""Oracle ladder, rung 3 (Phase 0.3): an INDEPENDENT ephemeris check.

Compares the site's engine (Swiss Ephemeris 2.10.03 WASM) against
Skyfield reading the JPL DE440 ephemeris directly (de440s.bsp) —
different code, different data from both Swiss and PyJHora, so this
rung catches bugs the PyJHora agreement benchmark cannot.

Method (stated so anyone can re-run it): for each sampled chart,
geometric geocentric vectors are formed from the barycentric
positions of body and Earth at the same instant (no light-time or
aberration terms — matching the site's TRUEPOS geometric flags),
rotated into the ecliptic-of-date frame, and the longitude compared
with the site's tropical longitude (sidereal + its own ayanamsa).
Skyfield's ecliptic frame is the TRUE ecliptic (with nutation); the
site prints MEAN-ecliptic longitudes (Swiss NONUT flag), so the
nutation in longitude (IAU 2000B, via skyfield.nutationlib) is
subtracted from the Skyfield side first. Residual frame error after
this correction is < 1 arcsec for every body (the obliquity cross
term is < 0.2 arcsec even for the Moon at max latitude).

Tolerance: 0.005 deg per body. A failure here is a FINDING, not a
tolerance problem: do not loosen this number to force green.

One documented exception, printed rather than failed: the MOON in
cases before 1945. The site's ephemeris (Swiss 2.10.03) is based on
JPL DE431; DE440/DE441 refit the lunar orbit (new tidal model), and
outside the LLR observation era the two generations' lunar
longitudes diverge — measured here at ~9 arcsec in the 1920s-40s,
~25 arcsec by 1900, and cross-checked against JPL Horizons (DE441),
which
agrees with Skyfield/DE440 to ~1 arcsec. That is an ephemeris-
generation difference, not a bug in either pipeline; the pre-1945
Moon differences are printed as NOTES so the divergence stays
visible and measured instead of being silently tolerated.

Needs: pip install skyfield; the DE440s kernel (~33 MB) is taken from
$SKYFIELD_EPH if set, else downloaded by Skyfield on first run.
"""
import json, math, os, sys

import numpy as np
from skyfield import framelib, nutationlib
from skyfield.api import load, load_file

TOL = 0.005
BODIES = ["sun", "moon", "mars barycenter", "mercury barycenter",
          "jupiter barycenter", "venus barycenter", "saturn barycenter"]
LABELS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]


def main():
    eph_path = os.environ.get("SKYFIELD_EPH")
    eph = load_file(eph_path) if eph_path else load("de440s.bsp")
    ts = load.timescale()
    ours = json.load(open(os.path.join(os.path.dirname(__file__),
                                       "ladder-ours.json")))
    earth = eph["earth"]
    diffs = {label: [] for label in LABELS}
    failures, notes = [], []
    for case in ours:
        y, mo, rest = case["utc"].split("-")
        d, hms = rest.split("T")
        hh, mm, ss = hms.rstrip("Z").split(":")
        t = ts.utc(int(y), int(mo), int(d), int(hh), int(mm), float(ss))
        R = framelib.ecliptic_frame.rotation_at(t)
        # Nutation in longitude (IAU 2000B): iau2000b returns
        # 1e-7 arcsec units. True-ecliptic minus dpsi = mean ecliptic.
        dpsi_deg = nutationlib.iau2000b(t.tt)[0] * 1e-7 / 3600.0
        ev = earth.at(t).position.au
        for label, body_name, mine in zip(LABELS, BODIES, case["tropical"]):
            v = eph[body_name].at(t).position.au - ev
            ve = R @ np.array(v)
            lon = (math.degrees(math.atan2(ve[1], ve[0])) - dpsi_deg) % 360
            diff = abs(lon - mine) % 360
            if diff > 180:
                diff = 360 - diff
            diffs[label].append(diff)
            if diff > TOL:
                if label == "Moon" and int(y) < 1945:
                    notes.append(f"{case['name']} Moon: {diff:.5f} deg "
                                 f"({diff * 3600:.1f} arcsec — DE431 vs "
                                 f"DE440 lunar-generation divergence, "
                                 f"documented in this file's docstring)")
                else:
                    failures.append(f"{case['name']} {label}: {diff:.5f} deg")
    print(f"Skyfield + DE440 ladder: {len(ours)} cases x 7 bodies, "
          f"tolerance {TOL} deg")
    for label in LABELS:
        ds = sorted(diffs[label])
        med = ds[len(ds) // 2]
        print(f"  {label:8s} max {max(ds):.5f} deg   median {med:.5f} deg")
    for n in notes:
        print("  NOTE " + n)
    if failures:
        print("FAILURES:\n" + "\n".join(failures))
        return 1
    print("Ladder: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
