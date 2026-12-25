#!/usr/bin/env python3
"""
build_gazetteer.py — build KundliVed's GeoNames place shards.

Source data (CC BY 4.0, https://www.geonames.org):
  dumps/IN.txt                GeoNames country dump for India (all features)
  dumps/cities500.txt         GeoNames world populated places, pop >= 500
  dumps/admin1CodesASCII.txt  admin-1 code -> name map (for Indian states)
  dumps/countryInfo.txt       ISO code -> country name map

Scope (deliberate, recorded in FEATURES-ADDED.md Phase E):
  * India: every populated place (feature class P) with population
    >= 1000 — that is every Indian place GeoNames carries a population
    for, down to small towns — PLUS every administrative seat
    (PPLC/PPLA/PPLA2..5/PPLG) regardless of population.
    The remaining ~550k Indian rows are population-0 hamlet names with
    no quality signal (frequent duplicate spellings); they are NOT
    shipped. The hand-checked 95-place list in site/js/places.js stays
    the first source, and the live Open-Meteo search remains the
    fallback for smaller places.
  * World (outside India): cities500 rows with population >= 5000.

Output: site/data/places/<shard>.json + site/data/places/index.json.
A shard is keyed by the first two characters of the normalised
(lowercase, diacritic-stripped) ASCII name, so the browser loads
exactly one small file per search prefix. Entries are
[name, region, lat, lon, ianaZone, population], sorted by population
descending inside each shard.

Also writes tools/gen-gazetteer/curated-diff.txt: where GeoNames
disagrees with a hand-checked places.js entry (coordinate delta
> 0.05 deg or a different timezone), for the record. The curated
entry always wins at runtime; nothing here changes it.

Usage:  python3 build_gazetteer.py [--dumps DIR] [--out DIR]
Re-running with a fresh GeoNames dump regenerates the dataset.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
DUMPS = HERE / "dumps"
OUT = REPO / "site" / "data" / "places"

INDIA_MIN_POP = 1000
WORLD_MIN_POP = 5000
ADMIN_SEAT_CODES = {"PPLC", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5", "PPLG"}


def norm(name: str) -> str:
    s = unicodedata.normalize("NFKD", name)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.lower()
    s = re.sub(r"^[^a-z0-9]+", "", s)
    return s


def shard_key(normed: str) -> str:
    k = re.sub(r"[^a-z0-9]", "_", normed[:2])
    return k.ljust(2, "_")


def levenshtein(a: str, b: str, cap: int) -> int:
    """Edit distance with an early-exit cap (returns cap+1 if exceeded)."""
    if abs(len(a) - len(b)) > cap:
        return cap + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        best = i
        for j, cb in enumerate(b, 1):
            v = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb))
            cur.append(v)
            best = min(best, v)
        if best > cap:
            return cap + 1
        prev = cur
    return prev[-1]


def load_admin1():
    m = {}
    for line in (DUMPS / "admin1CodesASCII.txt").read_text(encoding="utf-8").splitlines():
        parts = line.split("\t")
        if len(parts) >= 2:
            m[parts[0]] = parts[1]
    return m


def load_countries():
    m = {}
    for line in (DUMPS / "countryInfo.txt").read_text(encoding="utf-8").splitlines():
        if line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) >= 5:
            m[parts[0]] = parts[4]
    return m


def main():
    if "--dumps" in sys.argv:
        globals()["DUMPS"] = Path(sys.argv[sys.argv.index("--dumps") + 1])
    if "--out" in sys.argv:
        globals()["OUT"] = Path(sys.argv[sys.argv.index("--out") + 1])

    admin1 = load_admin1()
    countries = load_countries()

    # key: (normed name, region) -> entry  (dedupe keeps the largest pop)
    best = {}
    # normed alternate name -> entry (a place is also findable by its
    # ASCII alternate names: Solapur is filed by GeoNames as "Sholapur",
    # Panaji as "Panjim"; without this the search misses real cities)
    alt_index = {}

    def offer(name, asciiname, alternates, region, lat, lon, tz, pop):
        if not tz:
            return
        entry = [name, region, round(lat, 4), round(lon, 4), tz, pop]
        key = (norm(asciiname or name), region)
        cur = best.get(key)
        if cur is None or pop > cur[5]:
            best[key] = entry
        primary_norm = norm(asciiname or name)
        # Alternate names are worth indexing only when they are close
        # renames/transliterations of the primary (Solapur~Sholapur,
        # Panaji~Panjim, Banaras~Varanasi) — GeoNames also lists many
        # foreign-language exonyms (Panadzhi, Nova Goa) that nobody
        # searches by and that would bloat the shards. Rank candidates
        # by edit distance to the primary and keep the closest few.
        cands = {}
        for alt in (alternates or "").split(","):
            alt = alt.strip()
            if not alt or not alt.isascii():
                continue
            an = norm(alt)
            if len(an) < 4 or an == primary_norm:
                continue
            d = levenshtein(an, primary_norm, 5)
            if d <= 5 and (an not in cands or d < cands[an][0]):
                cands[an] = (d, alt)
        # Rank: alternates that live in a DIFFERENT shard first (they
        # are the ones a search would otherwise never reach), then by
        # distance. Without this, trivial spelling variants of the
        # primary (Bengaluro, Bengaluras…) crowd out the real renames
        # (Bangalore, Bombay, Banaras).
        pshard = shard_key(primary_norm)
        ranked = sorted(
            cands.items(),
            key=lambda kv: (0 if shard_key(kv[0]) != pshard else 1, kv[1][0]),
        )
        for an, (_d, alt) in ranked[:5]:
            cur_alt = alt_index.get(an)
            if cur_alt is None or pop > cur_alt[0][5]:
                # row = the place entry + the alternate text as a 7th
                # field, so the browser can match (and show) what the
                # user actually typed
                alt_index[an] = (entry, alt)

    india = 0
    for line in (DUMPS / "IN.txt").read_text(encoding="utf-8").splitlines():
        p = line.split("\t")
        if len(p) < 18 or p[6] != "P":
            continue
        pop = int(p[14] or 0)
        if pop < INDIA_MIN_POP and p[7] not in ADMIN_SEAT_CODES:
            continue
        region = admin1.get(f"IN.{p[10]}", "India")
        offer(p[1], p[2], p[3], region, float(p[4]), float(p[5]), p[17], pop)
        india += 1

    world = 0
    for line in (DUMPS / "cities500.txt").read_text(encoding="utf-8").splitlines():
        p = line.split("\t")
        if len(p) < 18 or p[8] == "IN":
            continue
        pop = int(p[14] or 0)
        if pop < WORLD_MIN_POP:
            continue
        offer(p[1], p[2], p[3], countries.get(p[8], p[8]), float(p[4]), float(p[5]), p[17], pop)
        world += 1

    # Hand-verified rename aliases: full renames whose edit distance is
    # too large for the automatic pass (Madras->Chennai, Allahabad->
    # Prayagraj, Vizag->Visakhapatnam…). Each maps the name people
    # still type to the primary GeoNames name; unresolved aliases are
    # printed so a future dump update surfaces the breakage loudly.
    RENAMES = {
        "Madras": "Chennai", "Allahabad": "Prayagraj",
        "Trivandrum": "Thiruvananthapuram", "Vizag": "Visakhapatnam",
        "Pondicherry": "Puducherry", "Gurgaon": "Gurugram",
        "Mysore": "Mysuru", "Mangalore": "Mangaluru",
        "Belgaum": "Belagavi", "Hubli": "Hubballi", "Bellary": "Ballari",
        "Bijapur": "Vijayapura", "Gulbarga": "Kalaburagi",
        "Shimoga": "Shivamogga",
        "Trichur": "Thrissur", "Trichy": "Tiruchirappalli",
        "Tuticorin": "Thoothukudi", "Cannanore": "Kannur",
        "Calicut": "Kozhikode", "Quilon": "Kollam",
        "Tanjore": "Thanjavur", "Tinnevelly": "Tirunelveli",
        "Palghat": "Palakkad",
        "Banaras": "Varanasi", "Benares": "Varanasi",
        "Bombay": "Mumbai", "Calcutta": "Kolkata",
        "Simla": "Shimla", "Conjeevaram": "Kanchipuram",
        # Reverse direction: GeoNames still files these populated
        # places under the older primary name.
        "Thalassery": "Tellicherry", "Udhagamandalam": "Ooty",
        "Tumakuru": "Tumkur",
        "Cawnpore": "Kanpur",
        "Jubblepore": "Jabalpur", "Waltair": "Visakhapatnam",
        "Peking": "Beijing", "Canton": "Guangzhou",
        "Saigon": "Ho Chi Minh City", "Rangoon": "Yangon",
        "Dacca": "Dhaka", "Leningrad": "Saint Petersburg",
    }
    by_primary = {}
    for (normed, _r), e in best.items():
        if normed not in by_primary or e[5] > by_primary[normed][5]:
            by_primary[normed] = e
    for old, primary in RENAMES.items():
        e = by_primary.get(norm(primary))
        if e is None:
            print(f"RENAME UNRESOLVED: {old} -> {primary}")
            continue
        an = norm(old)
        cur_alt = alt_index.get(an)
        if cur_alt is None or e[5] > cur_alt[0][5]:
            alt_index[an] = (e, old)

    shards = {}
    for (normed, _region), entry in best.items():
        shards.setdefault(shard_key(normed), []).append(entry)
    n_alt = 0
    for an, (entry, alt_text) in alt_index.items():
        row = entry + [alt_text]
        k = shard_key(an)
        if row not in shards.get(k, []):
            shards.setdefault(k, []).append(row)
            n_alt += 1
    print(f"alternate-name index rows: {n_alt}")
    for entries in shards.values():
        entries.sort(key=lambda e: -e[5])

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    total = 0
    for key, entries in sorted(shards.items()):
        # Per-shard dictionaries for region and timezone: most rows in a
        # shard share a handful of each, so indices keep the JSON small.
        regions = sorted({e[1] for e in entries})
        zones = sorted({e[4] for e in entries})
        ridx = {r: i for i, r in enumerate(regions)}
        zidx = {z: i for i, z in enumerate(zones)}
        rows = []
        for e in entries:
            row = [e[0], ridx[e[1]], e[2], e[3], zidx[e[4]], e[5]]
            if len(e) > 6:
                row.append(e[6])
            rows.append(row)
        doc = {
            "src": "GeoNames",
            "lic": "CC BY 4.0",
            "r": regions,
            "z": zones,
            "places": rows,
        }
        (OUT / f"{key}.json").write_text(
            json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
        )
        total += len(entries)

    index = {
        "dataset": "GeoNames populated places",
        "attribution": "Place data © GeoNames (https://www.geonames.org), CC BY 4.0",
        "scope": (
            f"India: populated places with population >= {INDIA_MIN_POP} plus all "
            f"administrative seats. World: cities with population >= {WORLD_MIN_POP}. "
            "The hand-checked curated list in the app takes precedence over this data."
        ),
        "counts": {"places": len(best), "rows": total, "shards": len(shards)},
        "shards": sorted(shards.keys()),
    }
    (OUT / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    print(f"india rows taken: {india}, world rows taken: {world}")
    print(f"unique places: {len(best)}, shard rows (incl. alternate names): {total} "
          f"in {len(shards)} shards -> {OUT}")

    curated_diff(REPO, best, alt_index)


def curated_diff(repo, best, alt_index=None):
    """Compare the hand-checked places.js entries against GeoNames."""
    src = (repo / "site" / "js" / "places.js").read_text(encoding="utf-8")
    entries = re.findall(
        r'\{\s*name:\s*"([^"]+)",\s*state:\s*"([^"]+)",\s*lat:\s*(-?[\d.]+),\s*lon:\s*(-?[\d.]+),\s*tz:\s*(-?\d+),\s*iana:\s*"([^"]+)"',
        src,
    )
    by_norm = {}
    for (normed, _r), e in best.items():
        by_norm.setdefault(normed, []).append(e)
    for an, (e, _alt_text) in (alt_index or {}).items():
        if e not in by_norm.get(an, []):
            by_norm.setdefault(an, []).append(e)
    lines = [
        "Curated places.js vs GeoNames — disagreements only.",
        "The curated entry always wins at runtime; this file is the record.",
        "",
    ]
    n_diff = 0
    for name, state, lat, lon, _tz, iana in entries:
        lat, lon = float(lat), float(lon)
        cands = by_norm.get(norm(name), [])
        if not cands:
            lines.append(f"NOT IN DATASET: {name}, {state} (curated only)")
            continue
        # nearest candidate wins the comparison
        g = min(cands, key=lambda e: abs(e[2] - lat) + abs(e[3] - lon))
        d = max(abs(g[2] - lat), abs(g[3] - lon))
        if d > 0.05 or g[4] != iana:
            n_diff += 1
            lines.append(
                f"DIFF: {name}, {state}: curated {lat},{lon} {iana} | "
                f"GeoNames {g[0]}, {g[1]} {g[2]},{g[3]} {g[4]} (max delta {d:.3f} deg)"
            )
    lines.append("")
    lines.append(f"{len(entries)} curated places compared, {n_diff} disagreements.")
    (HERE / "curated-diff.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"curated comparison: {len(entries)} places, {n_diff} disagreements -> curated-diff.txt")


if __name__ == "__main__":
    main()
