"""
KundliVed API — stateless FastAPI backend (Live Backend Wiring package).

POST /api/kundli computes a Vedic birth chart with Swiss Ephemeris 3
(pyswisseph3, Astrodienst's official wrapper; the 1200–2400 ephemeris,
JPL DE441 basis, is compiled into the library — no data files, and no
silent Moshier fallback as under the old pyswisseph 2.10.3.2 wheel,
which shipped no ephemeris files). It mirrors the exact conventions
the in-browser engine (site/js/kundli.js) verified against PyJHora
5.0.8; since Stage 5b the browser also runs Swiss Ephemeris 3
(3.02.00 / DE441 via swe3wasm), so the cloud cross-check compares two
independent implementations of the same ephemeris generation and is
judged at the site's 0.01° tolerance:
  - Lahiri ayanamsa by default; KP (SIDM_KRISHNAMURTI) and Raman
    (SIDM_RAMAN) selectable.
  - Position flags: SWIEPH | SIDEREAL | TRUEPOS | NOGDEFL | NONUT | SPEED
    (PyJHora's PLANET_FLAGS).
  - Mean node by default; True node selectable.
  - Whole-sign houses; Vimshottari dasha boundaries by PyJHora's
    true-tropical-year Sun-crossing method (solcross_ut).

Privacy: the service stores no birth data (only in-memory per-IP rate-limit timestamps) and does not log
request bodies (run uvicorn with --no-access-log; see api/README.md).
"""
import math
import os
import threading
from collections import OrderedDict
import time
from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo

import swisseph3 as swe
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

# --- CORS: allowed origins (edit this one line to add a domain) -----------
ALLOWED_ORIGINS = ["https://kundlived.pages.dev"]
if os.environ.get("KV_API_DEV") == "1":  # localhost only in explicit dev mode
    ALLOWED_ORIGINS += ["http://localhost:8000", "http://127.0.0.1:8000", "http://localhost:5173", "http://127.0.0.1:5173"]

app = FastAPI(title="KundliVed API", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)

# --- Request guards (audit round, Dec 2026) -------------------------------
# Lightweight, in-process protection for the compute endpoints. Never
# trust X-Forwarded-For for security decisions: Render appends to a
# caller-supplied value, so its leftmost entry can be spoofed. On Render,
# use the edge-supplied True-Client-IP header; elsewhere use the socket
# peer. The map is pruned and capped so rotating addresses cannot grow
# process memory without bound.
MAX_BODY_BYTES = 16 * 1024
RATE_LIMIT_PER_MIN = max(1, int(os.environ.get("KV_RATE_LIMIT_PER_MIN", "60")))
MAX_RATE_KEYS = 10_000
_rate_hits: OrderedDict[str, list[float]] = OrderedDict()
_rate_lock = threading.Lock()
_last_rate_prune = 0.0


class RequestGuards:
    """Pure ASGI request guard: bounded body buffering + per-client throttling."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope.get("path", "").startswith("/api/"):
            await self.app(scope, receive, send)
            return

        headers = {}
        for key, value in scope.get("headers", []):
            name = key.decode("latin-1").lower()
            if name in headers:
                headers[name] += b"," + value
            else:
                headers[name] = value

        raw_length = headers.get("content-length")
        if raw_length is not None:
            try:
                if int(raw_length) > MAX_BODY_BYTES:
                    await self._reject(send, 413, "Request body too large.")
                    return
            except ValueError:
                await self._reject(send, 400, "Invalid Content-Length header.")
                return

        # Read the actual ASGI body, including chunked/HTTP2 requests that
        # have no Content-Length. Buffer no more than the configured cap.
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > MAX_BODY_BYTES:
                await self._reject(send, 413, "Request body too large.")
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        render_ip = ""
        if os.environ.get("RENDER", "").lower() == "true":
            render_ip = headers.get("true-client-ip", b"").decode("latin-1").strip()
        peer = scope.get("client")
        ip = render_ip or (peer[0] if peer else "unknown")
        now = time.monotonic()
        with _rate_lock:
            global _last_rate_prune
            if now - _last_rate_prune >= 60.0:
                expired = [key for key, stamps in _rate_hits.items()
                           if not stamps or now - stamps[-1] >= 60.0]
                for key in expired:
                    _rate_hits.pop(key, None)
                _last_rate_prune = now

            hits = [t for t in _rate_hits.get(ip, []) if now - t < 60.0]
            if len(hits) >= RATE_LIMIT_PER_MIN:
                retry = max(1, int(60.0 - (now - hits[0])) + 1)
                await self._reject(send, 429, "Too many requests — please slow down and retry shortly.",
                                   [(b"retry-after", str(retry).encode("ascii"))])
                return
            hits.append(now)
            _rate_hits[ip] = hits
            _rate_hits.move_to_end(ip)
            while len(_rate_hits) > MAX_RATE_KEYS:
                _rate_hits.popitem(last=False)

        replayed = False
        async def replay_receive():
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay_receive, send)

    @staticmethod
    async def _reject(send, status, detail, extra_headers=None):
        payload = ('{"detail":"' + detail.replace('"', '\\"') + '"}').encode("utf-8")
        headers = [(b"content-type", b"application/json"), (b"content-length", str(len(payload)).encode("ascii"))]
        headers.extend(extra_headers or [])
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": payload})


app.add_middleware(RequestGuards)

FLAGS = swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_TRUEPOS | swe.FLG_NOGDEFL | swe.FLG_NONUT | swe.FLG_SPEED
AVG_GREGORIAN_YEAR = 365.2425

SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"]
VIM_ORDER = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"]
VIM_YEARS = {"Ketu": 7, "Venus": 20, "Sun": 6, "Moon": 10, "Mars": 7, "Rahu": 18, "Jupiter": 16, "Saturn": 19, "Mercury": 17}
TITHI_NAMES = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima", "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Amavasya"]
YOGA_NAMES = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyana", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"]
VARA_NAMES = ["Sunday (Ravivara)", "Monday (Somavara)", "Tuesday (Mangalavara)", "Wednesday (Budhavara)", "Thursday (Guruvara)", "Friday (Shukravara)", "Saturday (Shanivara)"]
GRAHAS = [("Sun", swe.SUN), ("Moon", swe.MOON), ("Mars", swe.MARS), ("Mercury", swe.MERCURY), ("Jupiter", swe.JUPITER), ("Venus", swe.VENUS), ("Saturn", swe.SATURN)]
NAK_SPAN = 360.0 / 27.0
AYANAMSA_MODES = {"Lahiri": swe.SIDM_LAHIRI, "KP": swe.SIDM_KRISHNAMURTI, "Raman": swe.SIDM_RAMAN, "True Chitra": swe.SIDM_TRUE_CITRA}

# Swiss Ephemeris keeps the sidereal mode in global C state; all computation is
# serialized through this lock so concurrent requests using different
# ayanamsas can never race.
SWE_LOCK = threading.Lock()


def _acquire_swe_lock():
    """Take SWE_LOCK with a bounded wait: a backed-up queue must answer
    503 quickly instead of hanging every worker thread indefinitely."""
    if not SWE_LOCK.acquire(timeout=5.0):
        raise HTTPException(status_code=503,
                            detail="Server busy — the ephemeris queue is full; please retry in a few seconds.")


# Supported birth years. Swiss Ephemeris 3's built-in ephemeris covers
# 1200–2400 (in practice up to 2399-12-31; the first days of 1200 also
# fall outside it). Unlike the old Moshier fallback, which silently
# answered for any year, SE3 raises swisseph3.Error outside its range —
# so out-of-range years are rejected here with a clean 422, and any
# residual ephemeris-range error during computation (e.g. a Vimshottari
# span that runs past 2399) is likewise mapped to 422, never a 500.
MIN_BIRTH_YEAR = 1200
MAX_BIRTH_YEAR = 2399


def _parse_dob_tob(dob: str, tob: str):
    """Strict YYYY-MM-DD / HH:MM parsing → (y, mo, d, hh, mm).

    Anything malformed or calendrically impossible (Feb 30, 25:99, a
    reordered date) is a client error: HTTP 422, never an unhandled 500.
    Birth years outside the built-in ephemeris range (1200–2399) are
    likewise a 422.
    """
    try:
        y, mo, d = (int(x) for x in dob.split("-"))
        hh, mm = (int(x) for x in tob.split(":"))
        date(y, mo, d)  # rejects impossible calendar dates
        if not (0 <= hh <= 23 and 0 <= mm <= 59):
            raise ValueError("time of birth out of range")
    except (ValueError, AttributeError) as e:
        raise HTTPException(status_code=422,
                            detail=f"Invalid dob/tob: expected dob as YYYY-MM-DD and tob as HH:MM (24-hour). ({e})")
    if not (MIN_BIRTH_YEAR <= y <= MAX_BIRTH_YEAR):
        raise HTTPException(
            status_code=422,
            detail=(f"Birth year {y} is outside the supported range "
                    f"{MIN_BIRTH_YEAR}–{MAX_BIRTH_YEAR} (the Swiss Ephemeris 3 "
                    f"built-in ephemeris covers 1200–2400)."))
    return y, mo, d, hh, mm


def _ephemeris_range_422(e: Exception) -> HTTPException:
    """Map a Swiss Ephemeris range error to a clean client error."""
    return HTTPException(
        status_code=422,
        detail=("Date outside the Swiss Ephemeris 3 built-in ephemeris "
                "range (1200–2400); for a kundli the full 120-year "
                f"Vimshottari span must also lie inside it. ({e})"))


def norm360(x):
    return x % 360.0


def nakshatra_of(abs_lon):
    idx = int(norm360(abs_lon) // NAK_SPAN)
    within = norm360(abs_lon) - idx * NAK_SPAN
    pada = int(within // (NAK_SPAN / 4)) + 1
    return {"index": idx, "name": NAKSHATRAS[idx], "pada": pada, "lord": VIM_ORDER[idx % 9], "within": within}


def navamsa_sign(abs_lon):
    # Exact port of kundli.js navamsaSign: movable -> start at the sign,
    # fixed -> 9th from it, dual -> 5th from it.
    sign = int(norm360(abs_lon) // 30)
    part = int((norm360(abs_lon) % 30) // (30.0 / 9.0))
    modality = sign % 3
    if modality == 0:
        start = sign
    elif modality == 1:
        start = (sign + 8) % 12
    else:
        start = (sign + 4) % 12
    return (start + part) % 12


def karana_of(elongation):
    idx = int(norm360(elongation) // 6)
    fixed = {0: "Kimstughna", 57: "Shakuni", 58: "Chatushpada", 59: "Naga"}
    if idx in fixed:
        return fixed[idx]
    movable = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"]
    return movable[(idx - 1) % 7]


def tropical_sun(jd):
    return swe.calc_ut(jd, swe.SUN, swe.FLG_SWIEPH)[0][0]


def dasha_end_jd(start_jd, years):
    if years == 0:
        return start_jd
    start_sun = tropical_sun(start_jd)
    frac = years % 1.0
    target = norm360(start_sun + frac * 360.0)
    approx_days = years * AVG_GREGORIAN_YEAR
    seed = start_jd + approx_days - 0.001 if approx_days < 1.0 else start_jd + approx_days - min(30.0, approx_days / 4.0)
    return swe.solcross_ut(target, seed)


def dasha_start_jd(birth_jd, elapsed_years):
    birth_sun = tropical_sun(birth_jd)
    whole = math.floor(elapsed_years)
    frac = elapsed_years - whole
    anchor = birth_jd
    for _ in range(whole):
        anchor = swe.solcross_ut(birth_sun, anchor - AVG_GREGORIAN_YEAR - 1.0)
    target = norm360(birth_sun - frac * 360.0)
    seed = anchor - (frac * AVG_GREGORIAN_YEAR + 15.0)
    return swe.solcross_ut(target, seed)


def jd_to_date(jd, tz_minutes):
    r = swe.revjul(jd + tz_minutes / 1440.0)
    return f"{r[0]:04d}-{r[1]:02d}-{r[2]:02d}"


def vimshottari(jd_ut, moon_abs, tz_minutes):
    nak = nakshatra_of(moon_abs)
    frac_elapsed = nak["within"] / NAK_SPAN
    start_idx = VIM_ORDER.index(nak["lord"])
    elapsed = frac_elapsed * VIM_YEARS[nak["lord"]]
    md_start = dasha_start_jd(jd_ut, elapsed)
    import time as _t
    now_jd = _t.time() / 86400.0 + 2440587.5
    mahadashas = []
    for i in range(9):
        lord = VIM_ORDER[(start_idx + i) % 9]
        years = VIM_YEARS[lord]
        md_end = dasha_end_jd(md_start, years)
        ads = []
        ad_start = md_start
        remaining = years
        for j in range(9):
            ad_lord = VIM_ORDER[(VIM_ORDER.index(lord) + j) % 9]
            ad_years = years * VIM_YEARS[ad_lord] / 120.0
            if j == 8:
                ad_end = md_end
            else:
                ad_end = dasha_end_jd(ad_start, ad_years)
                if not (ad_start < ad_end < md_end):
                    ad_end = ad_start + (md_end - ad_start) * (ad_years / remaining)
            ads.append({"lord": ad_lord, "startDate": jd_to_date(ad_start, tz_minutes), "endDate": jd_to_date(ad_end, tz_minutes),
                        "isCurrent": now_jd >= ad_start and now_jd < ad_end, "startJd": ad_start, "endJd": ad_end, "nominalYears": ad_years})
            ad_start = ad_end
            remaining -= ad_years
        mahadashas.append({"lord": lord, "years": years, "startDate": jd_to_date(md_start, tz_minutes), "endDate": jd_to_date(md_end, tz_minutes),
                           "isCurrent": now_jd >= md_start and now_jd < md_end, "startJd": md_start, "endJd": md_end, "antardashas": ads})
        md_start = md_end
    return {"startLord": nak["lord"], "balanceYears": VIM_YEARS[nak["lord"]] - elapsed, "mahadashas": mahadashas}


# --- Ashtakavarga (port of site/js/advanced.js, PyJHora mirror) -----------
ASHTAKA_DICT = {"0": [[1, 2, 4, 7, 8, 9, 10, 11], [3, 6, 10, 11], [1, 2, 4, 7, 8, 9, 10, 11], [3, 5, 6, 9, 10, 11, 12], [5, 6, 9, 11], [6, 7, 12], [1, 2, 4, 7, 8, 9, 10, 11], [3, 4, 6, 10, 11, 12]], "1": [[3, 6, 7, 8, 10, 11], [1, 3, 6, 7, 9, 10, 11], [2, 3, 5, 6, 10, 11], [1, 3, 4, 5, 7, 8, 10, 11], [1, 2, 4, 7, 8, 10, 11], [3, 4, 5, 7, 9, 10, 11], [3, 5, 6, 11], [3, 6, 10, 11]], "2": [[3, 5, 6, 10, 11], [3, 6, 11], [1, 2, 4, 7, 8, 10, 11], [3, 5, 6, 11], [6, 10, 11, 12], [6, 8, 11, 12], [1, 4, 7, 8, 9, 10, 11], [1, 3, 6, 10, 11]], "3": [[5, 6, 9, 11, 12], [2, 4, 6, 8, 10, 11], [1, 2, 4, 7, 8, 9, 10, 11], [1, 3, 5, 6, 9, 10, 11, 12], [6, 8, 11, 12], [1, 2, 3, 4, 5, 8, 9, 11], [1, 2, 4, 7, 8, 9, 10, 11], [1, 2, 4, 6, 8, 10, 11]], "4": [[1, 2, 3, 4, 7, 8, 9, 10, 11], [2, 5, 7, 9, 11], [1, 2, 4, 7, 8, 10, 11], [1, 2, 4, 5, 6, 9, 10, 11], [1, 2, 3, 4, 7, 8, 10, 11], [2, 5, 6, 9, 10, 11], [3, 5, 6, 12], [1, 2, 4, 5, 6, 7, 9, 10, 11]], "5": [[8, 11, 12], [1, 2, 3, 4, 5, 8, 9, 11, 12], [3, 4, 6, 9, 11, 12], [3, 5, 6, 9, 11], [5, 8, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9, 10, 11], [3, 4, 5, 8, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9, 11]], "6": [[1, 2, 4, 7, 8, 10, 11], [3, 6, 11], [3, 5, 6, 10, 11, 12], [6, 8, 9, 10, 11, 12], [5, 6, 11, 12], [6, 11, 12], [3, 5, 6, 11], [1, 3, 4, 6, 10, 11]], "7": [[3, 4, 6, 10, 11, 12], [3, 6, 10, 11, 12], [1, 3, 6, 10, 11], [1, 2, 4, 6, 8, 10, 11], [1, 2, 4, 5, 6, 7, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9], [1, 3, 4, 6, 10, 11], [3, 6, 10, 11]]}


def compute_ashtakavarga(signs8, lagna_sign):
    """signs8: signs of [Sun..Saturn, Rahu]; returns {bav, sav, savTotal}."""
    import copy
    d = copy.deepcopy(ASHTAKA_DICT)
    def add(row, v):
        if v not in row:
            row.append(v); row.sort()
    def rem(row, v):
        if v in row:
            row.remove(v)
    add(d["1"][1], 9); rem(d["1"][2], 9); add(d["1"][4], 2); rem(d["1"][4], 12); add(d["5"][2], 4); rem(d["5"][2], 5)
    p2h = {i: signs8[i] for i in range(8)}
    bav = [[0] * 12 for _ in range(8)]
    for p in range(8):
        for op in range(8):
            pr = lagna_sign if op == 7 else p2h[op]
            for o in d[str(p)][op]:
                bav[p][(o - 1 + pr) % 12] += 1
    sav = [sum(bav[r][c] for r in range(7)) for c in range(12)]
    return {"bav": bav, "sav": sav, "savTotal": sum(sav)}


def pratyantars(ad, tz_minutes):
    import time as _t
    now_jd = _t.time() / 86400.0 + 2440587.5
    out = []
    start = ad["startJd"]
    remaining = ad["nominalYears"]
    start_idx = VIM_ORDER.index(ad["lord"])
    for j in range(9):
        lord = VIM_ORDER[(start_idx + j) % 9]
        yrs = ad["nominalYears"] * VIM_YEARS[lord] / 120.0
        if j == 8:
            end = ad["endJd"]
        else:
            end = dasha_end_jd(start, yrs)
            if not (start < end < ad["endJd"]):
                end = start + (ad["endJd"] - start) * (yrs / remaining)
        out.append({"lord": lord, "startDate": jd_to_date(start, tz_minutes), "endDate": jd_to_date(end, tz_minutes),
                    "isCurrent": now_jd >= start and now_jd < end})
        start = end
        remaining -= yrs
    return out


class KundliRequest(BaseModel):
    dob: str  # "YYYY-MM-DD"
    tob: str  # "HH:MM"
    approximateTime: bool = False
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    tz: str = "Asia/Kolkata"  # IANA name, e.g. "Asia/Kolkata"
    tzOffsetMinutes: int | None = Field(default=None, ge=-720, le=840)  # manual UTC offset; wins over tz when set
    ayanamsa: Literal["Lahiri", "KP", "Raman", "True Chitra"] = "Lahiri"
    node: Literal["Mean", "True"] = "Mean"


@app.get("/health")
def health():
    # Backward compatible ("status" unchanged) plus truthful engine
    # reporting. probeRetflag is the retflag of a real FLG_SWIEPH Sun
    # computation at J2000: under the old pyswisseph wheel it carried
    # the Moshier bit (4) with the SWIEPH bit cleared — the silent
    # fallback this upgrade removes. In SE3 FLG_MOSEPH is an alias of
    # FLG_SWIEPH (both 2) and bit 4 is unused, so the check is:
    # SWIEPH bit set, old-Moshier bit 4 clear.
    probe = swe.calc_ut(2451545.0, swe.SUN, swe.FLG_SWIEPH | swe.FLG_SPEED)
    return {
        "status": "ok",
        "engine": "Swiss Ephemeris (pyswisseph3)",
        "version": swe.version,
        "ephemeris": "built-in ephemeris 1200–2400, JPL DE441 basis, no data files, no Moshier fallback",
        "probeRetflag": probe[1],
    }


@app.post("/api/kundli")
def kundli(req: KundliRequest):
    # Serialize all Swiss Ephemeris work through SWE_LOCK (see above).
    _acquire_swe_lock()
    try:
        return _kundli_impl(req)
    except swe.Error as e:
        raise _ephemeris_range_422(e)
    finally:
        SWE_LOCK.release()


def _kundli_impl(req: KundliRequest):
    y, mo, d, hh, mm = _parse_dob_tob(req.dob, req.tob)
    if req.approximateTime:
        hh, mm = 12, 0
    # UTC offset (minutes) at the birth moment: an explicit manual offset
    # wins (custom coordinates with a hand-picked zone); otherwise the
    # IANA database resolves it, DST included.
    if req.tzOffsetMinutes is not None:
        tz_minutes = req.tzOffsetMinutes
    else:
        try:
            offset = datetime(y, mo, d, hh, mm, tzinfo=ZoneInfo(req.tz)).utcoffset()
        except (ValueError, KeyError):
            raise HTTPException(status_code=422, detail=f"Unknown IANA timezone: {req.tz!r}")
        tz_minutes = int(offset.total_seconds() // 60)
    utc_hour = hh + mm / 60.0 - tz_minutes / 60.0
    jd_ut = swe.julday(y, mo, d, utc_hour)

    mode = AYANAMSA_MODES.get(req.ayanamsa, swe.SIDM_LAHIRI)
    swe.set_sid_mode(mode)
    ayanamsa_value = swe.get_ayanamsa_ut(jd_ut)

    node_body = swe.TRUE_NODE if req.node == "True" else swe.MEAN_NODE
    grahas = []
    for name, body in GRAHAS:
        r = swe.calc_ut(jd_ut, body, FLAGS)
        grahas.append((name, norm360(r[0][0]), r[0][3] < 0))
    r = swe.calc_ut(jd_ut, node_body, FLAGS)
    rahu_abs = norm360(r[0][0])
    grahas.append(("Rahu", rahu_abs, True))
    grahas.append(("Ketu", norm360(rahu_abs + 180.0), True))

    # pyswisseph3 houses_ex follows C indexing: cusps has 13 entries,
    # cusps[0] unused, house n at cusps[n] (old pyswisseph returned 12
    # with house 1 at cusps[0]). Only ascmc[0] (Ascendant) is used
    # here, whose index is unchanged, so no cusp shift applies.
    cusps, ascmc = swe.houses_ex(jd_ut, req.lat, req.lon, b"W")
    lagna_abs = norm360(ascmc[0] - ayanamsa_value)
    lagna_sign = int(lagna_abs // 30)

    def graha_obj(name, abs_lon, retro):
        sign = int(abs_lon // 30)
        deg = abs_lon % 30
        return {"name": name, "abs": abs_lon, "sign": sign, "signName": SIGNS[sign], "degree": deg,
                "nakshatra": nakshatra_of(abs_lon), "retrograde": retro,
                "d9Sign": navamsa_sign(abs_lon), "d9SignName": SIGNS[navamsa_sign(abs_lon)],
                "house": ((sign - lagna_sign) % 12) + 1,
                "boundaryDist": min(deg, 30 - deg)}

    graha_objs = [graha_obj(n, a, rt) for (n, a, rt) in grahas]
    lagna_obj = graha_obj("Lagna", lagna_abs, False)
    moon = next(g for g in graha_objs if g["name"] == "Moon")
    sun = next(g for g in graha_objs if g["name"] == "Sun")

    elong = norm360(moon["abs"] - sun["abs"])
    tithi_idx = int(elong // 12)
    yoga_idx = int(norm360(sun["abs"] + moon["abs"]) // NAK_SPAN)
    vara_idx = date(y, mo, d).weekday()  # Monday=0
    vara_name = VARA_NAMES[(vara_idx + 1) % 7]
    panchanga = {
        "tithi": {"number": tithi_idx + 1, "name": TITHI_NAMES[tithi_idx], "paksha": "Shukla" if tithi_idx < 15 else "Krishna"},
        "yoga": {"number": yoga_idx + 1, "name": YOGA_NAMES[yoga_idx]},
        "karana": {"name": karana_of(elong)},
        "vara": {"index": (vara_idx + 1) % 7, "name": vara_name},
        "nakshatra": moon["nakshatra"],
    }
    dashas = vimshottari(jd_ut, moon["abs"], tz_minutes)
    for md in dashas["mahadashas"]:
        for ad in md["antardashas"]:
            ad["pratyantardashas"] = pratyantars(ad, tz_minutes)
    signs8 = [next(g for g in graha_objs if g["name"] == n)["sign"] for n in ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu"]]
    ashtakavarga = compute_ashtakavarga(signs8, lagna_sign)

    sandhi = [g["name"] for g in graha_objs if g["boundaryDist"] < 1]
    sandhi_alert = {"active": len(sandhi) > 0, "grahas": sandhi,
                    "moon": moon["boundaryDist"] < 1,
                    "message": ("Near a sign edge (Sandhi): " + ", ".join(sandhi)) if sandhi else ""}

    def chart_view(varga):
        if varga == "D1":
            return {"lagnaSign": lagna_sign, "planets": [{"name": g["name"], "sign": g["sign"], "degree": g["degree"], "house": g["house"], "retrograde": g["retrograde"]} for g in graha_objs]}
        return {"lagnaSign": lagna_obj["d9Sign"], "planets": [{"name": g["name"], "sign": g["d9Sign"], "degree": g["degree"], "house": ((g["d9Sign"] - lagna_obj["d9Sign"]) % 12) + 1, "retrograde": g["retrograde"]} for g in graha_objs]}

    chart = {
        "jdUt": jd_ut, "ayanamsa": ayanamsa_value,
        "lagna": {**lagna_obj, "name": "Lagna"},
        "grahas": graha_objs, "panchanga": panchanga, "vimshottari": dashas,
        "moonBoundary": moon["boundaryDist"] < 0.05,
        "settings": {"ayanamsaName": req.ayanamsa, "nodeConvention": f"{req.node} node", "engine": f"Swiss Ephemeris {swe.version} (pyswisseph3, built-in DE441 ephemeris) via PyJHora-mirrored conventions"},
        "input": {"year": y, "month": mo, "day": d, "hour": hh, "minute": mm, "tzOffsetMinutes": tz_minutes, "lat": req.lat, "lon": req.lon, "nodeType": req.node.lower()},
    }
    return {
        "source": "api",
        "panchang": panchanga,
        "D1": chart_view("D1"),
        "D9": chart_view("D9"),
        "dashas": dashas,
        "ayanamsaValue": ayanamsa_value,
        "sandhiAlert": sandhi_alert,
        "ashtakavarga": ashtakavarga,
        "SAV": ashtakavarga["sav"],
        "chart": chart,
    }


# --- Milan mirror (cross-check only; the site computes on-device first) ---
from api.milan import gun_milan as _gun_milan, sidereal_moon as _sidereal_moon


class PersonInput(BaseModel):
    dob: str  # "YYYY-MM-DD"
    tob: str  # "HH:MM"
    tzOffsetMinutes: int = Field(default=330, ge=-720, le=840)


class MilanRequest(BaseModel):
    girl: PersonInput
    boy: PersonInput


@app.post("/api/milan")
def milan(req: MilanRequest):
    # Parse first (malformed input → 422 without touching the lock);
    # the Moon computations stay INSIDE SWE_LOCK because sidereal_moon
    # sets the global sidereal mode, exactly as before.
    girl = _parse_dob_tob(req.girl.dob, req.girl.tob)
    boy = _parse_dob_tob(req.boy.dob, req.boy.tob)
    _acquire_swe_lock()
    try:
        result = _gun_milan(
            _sidereal_moon(*girl, req.girl.tzOffsetMinutes),
            _sidereal_moon(*boy, req.boy.tzOffsetMinutes),
        )
    except swe.Error as e:
        raise _ephemeris_range_422(e)
    finally:
        SWE_LOCK.release()
    result["source"] = "api-mirror"
    return result
