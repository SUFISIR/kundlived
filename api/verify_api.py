#!/usr/bin/env python3
"""
KundliVed API verification — run against a locally running server:
  uvicorn api.main:app --port 8937 --no-access-log   (in another shell)
  python3 api/verify_api.py [base_url]

Checks POST /api/kundli for the golden chart against qa/golden-chart.json
(positions within 0.01 deg, SAV exact, dasha dates exact) and POST
/api/milan against the two reference pairs from engine-test/gun_milan.py.
Also checks the audit-round hardening: malformed inputs must answer
HTTP 422 (never 500), oversized bodies 413, and a burst must trip the
per-IP rate limit (429). The burst runs LAST — after it, this client IP
is throttled for up to a minute.

Stage 5a (Swiss Ephemeris 3): GET /health must report engine version
3.x, and its probe retflag must carry the SWIEPH bit (2) with the old
Moshier bit (4) clear — under the old pyswisseph wheel the deployed
API silently computed with Moshier (retflag had bit 4 set, SWIEPH
cleared). Birth years outside the built-in ephemeris range
(1200–2399) must answer 422, never 500.
"""
import json
import sys
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8937"


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as r:
        return json.loads(r.read())


def post(path, payload):
    req = urllib.request.Request(BASE + path, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def post_status(path, payload, extra_headers=None):
    """POST and return the HTTP status code, whatever it is."""
    headers = {"Content-Type": "application/json", **(extra_headers or {})}
    req = urllib.request.Request(BASE + path, data=json.dumps(payload).encode(),
                                 headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def post_chunked_status(path, payload):
    """Send JSON without Content-Length to exercise the streamed body cap."""
    import http.client
    from urllib.parse import urlsplit
    target = urlsplit(BASE)
    conn = http.client.HTTPConnection(target.hostname, target.port or 80, timeout=30)
    raw = json.dumps(payload).encode()
    chunks = (raw[i:i + 4096] for i in range(0, len(raw), 4096))
    conn.request("POST", path, body=chunks,
                 headers={"Content-Type": "application/json"}, encode_chunked=True)
    response = conn.getresponse()
    status = response.status
    response.read()
    conn.close()
    return status


def main():
    golden = json.load(open("qa/golden-chart.json"))
    passed = failed = 0

    def ok(name, cond, extra=""):
        nonlocal passed, failed
        if cond:
            passed += 1
            print("PASS", name)
        else:
            failed += 1
            print("FAIL", name, extra)

    # --- Stage 5a: engine identity (SE3, no silent Moshier) ----------
    h = get("/health")
    ok("health status ok", h.get("status") == "ok", str(h))
    ok("health engine version is 3.x", str(h.get("version", "")).startswith("3."), str(h.get("version")))
    ok("health probe retflag: SWIEPH bit set, old Moshier bit (4) clear",
       bool(h.get("probeRetflag", 0) & 2) and not (h.get("probeRetflag", 0) & 4),
       str(h.get("probeRetflag")))

    r = post("/api/kundli", {"dob": "1996-05-29", "tob": "16:59", "approximateTime": False,
                             "lat": 29.1492, "lon": 75.7217, "tz": "Asia/Kolkata",
                             "ayanamsa": "Lahiri", "node": "Mean"})
    ok("ayanamsa within 0.01", abs(r["ayanamsaValue"] - golden["settings"]["ayanamsa_value_deg"]) <= 0.01,
       str(r["ayanamsaValue"]))
    sign_idx = {s: i for i, s in enumerate(["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"])}
    planets = {p["name"]: p for p in r["D1"]["planets"]}
    for name, ref in golden["d1_positions"].items():
        if not isinstance(ref, dict):
            continue
        if name == "Lagna":
            got_sign, got_deg = r["chart"]["lagna"]["sign"], r["chart"]["lagna"]["degree"]
        else:
            got_sign, got_deg = planets[name]["sign"], planets[name]["degree"]
        ok(f"{name} position within 0.01 deg",
           got_sign == sign_idx[ref["sign"]] and abs(got_deg - ref["degree"]) <= 0.01,
           f"got sign {got_sign} deg {got_deg:.4f}, want {ref['sign']} {ref['degree']}")
    ok("SAV exact", r["SAV"] == golden["ashtakavarga_sav"]["row"], str(r["SAV"]))
    cur_md = next(m for m in r["dashas"]["mahadashas"] if m["isCurrent"])
    cur_ad = next(a for a in cur_md["antardashas"] if a["isCurrent"])
    ref_ad = golden["vimshottari"]["jupiter_venus_antardasha"]
    ok("current period is Jupiter-Venus", cur_md["lord"] == "Jupiter" and cur_ad["lord"] == "Venus")
    ok("Jupiter-Venus dates exact", cur_ad["startDate"] == ref_ad["start"] and cur_ad["endDate"] == ref_ad["end"],
       f"{cur_ad['startDate']}..{cur_ad['endDate']}")
    ok("pratyantardashas present (9 in current AD)", len(cur_ad["pratyantardashas"]) == 9)
    ok("sandhi alert fires for golden Moon", r["sandhiAlert"]["active"] and r["sandhiAlert"]["moon"])

    m1 = post("/api/milan", {"girl": {"dob": "1995-08-15", "tob": "10:30", "tzOffsetMinutes": 330},
                             "boy": {"dob": "1996-05-29", "tob": "16:59", "tzOffsetMinutes": 330}})
    ok("milan Pair A = 19.5", m1["total"] == 19.5, str(m1["total"]))
    m2 = post("/api/milan", {"girl": {"dob": "2000-01-01", "tob": "12:00", "tzOffsetMinutes": 330},
                             "boy": {"dob": "1998-02-14", "tob": "08:15", "tzOffsetMinutes": 330}})
    ok("milan Pair B = 26.5", m2["total"] == 26.5, str(m2["total"]))

    # --- Audit-round hardening: malformed input → 422, never 500 -------
    base = {"dob": "1996-05-29", "tob": "16:59", "lat": 29.1492, "lon": 75.7217, "tz": "Asia/Kolkata"}
    bad_cases = [
        ("kundli dob wrong order", {**base, "dob": "29-05-1996"}),
        ("kundli dob Feb 30", {**base, "dob": "1996-02-30"}),
        ("kundli tob 25:99", {**base, "tob": "25:99"}),
        ("kundli lat 129", {**base, "lat": 129.1}),
        ("kundli lon -181", {**base, "lon": -181.0}),
        ("kundli unknown tz", {**base, "tz": "Nowhere/Zone"}),
        ("kundli tzOffsetMinutes 9999", {**base, "tzOffsetMinutes": 9999}),
        ("kundli ayanamsa bogus", {**base, "ayanamsa": "Bogus"}),
        ("kundli node bogus", {**base, "node": "Bogus"}),
        # Stage 5a: outside the SE3 built-in ephemeris (1200–2399) the
        # old Moshier fallback silently answered; now a clean 422.
        ("kundli year 1199 (before built-in ephemeris)", {**base, "dob": "1199-05-29"}),
        ("kundli year 2400 (after built-in ephemeris)", {**base, "dob": "2400-05-29"}),
        ("kundli year 1000", {**base, "dob": "1000-05-29"}),
        # Birth inside the range but the 120-year Vimshottari span runs
        # past 2399: ephemeris-range error must also map to 422.
        ("kundli year 2350 (dasha span past 2399)", {**base, "dob": "2350-05-29"}),
    ]
    for name, payload in bad_cases:
        ok(f"{name} → 422", post_status("/api/kundli", payload) == 422)
    ok("milan dob malformed → 422", post_status("/api/milan", {
        "girl": {"dob": "x", "tob": "10:30", "tzOffsetMinutes": 330},
        "boy": {"dob": "1996-05-29", "tob": "16:59", "tzOffsetMinutes": 330}}) == 422)
    ok("milan tzOffsetMinutes 9999 → 422", post_status("/api/milan", {
        "girl": {"dob": "1995-08-15", "tob": "10:30", "tzOffsetMinutes": 9999},
        "boy": {"dob": "1996-05-29", "tob": "16:59", "tzOffsetMinutes": 330}}) == 422)
    ok("milan year 2401 → 422", post_status("/api/milan", {
        "girl": {"dob": "2401-08-15", "tob": "10:30", "tzOffsetMinutes": 330},
        "boy": {"dob": "1996-05-29", "tob": "16:59", "tzOffsetMinutes": 330}}) == 422)
    ok("kundli valid still → 200", post_status("/api/kundli", base) == 200)

    # Oversized body → 413 (16 KB cap in the request-guards middleware).
    big = {**base, "pad": "x" * 20000}
    ok("kundli oversized body with Content-Length → 413", post_status("/api/kundli", big) == 413)
    ok("kundli oversized chunked body without Content-Length → 413", post_chunked_status("/api/kundli", big) == 413)

    # Rate limit burst → 429 (default cap: 60 /api requests per minute
    # per IP; this suite has already used some of the window). Runs last.
    got_429 = False
    # Invalid birth date exits before expensive ephemeris work, keeping
    # this abuse-control test fast enough to stay inside the 60-second
    # rate window while still passing through the same API middleware.
    rate_probe = {**base, "dob": "not-a-date"}
    for i in range(100):
        # A caller-supplied X-Forwarded-For value must not create a new
        # rate-limit identity. Render supplies True-Client-IP at its edge;
        # local runs use the socket peer. Unique spoofed values must still
        # hit the same per-client bucket.
        spoof = {"X-Forwarded-For": f"198.51.100.{(i % 250) + 1}", "True-Client-IP": "203.0.113.77"}
        if post_status("/api/kundli", rate_probe, spoof) == 429:
            got_429 = True
            break
    ok("rate limit burst resists spoofed X-Forwarded-For → 429", got_429)

    print(f"\n== API verify: {passed} passed, {failed} failed ==")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
