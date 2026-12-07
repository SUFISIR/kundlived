/**
 * gazetteer.js — the GeoNames place index (Phase E).
 *
 * Data: site/data/places/<shard>.json, derived from the GeoNames
 * database (https://www.geonames.org, CC BY 4.0) by
 * tools/gen-gazetteer/build_gazetteer.py. Scope: Indian populated
 * places with population >= 1000 plus all administrative seats, and
 * world cities with population >= 5000 — 66,977 places, each also
 * findable by its close alternate names (Solapur for Sholapur,
 * Banaras for Varanasi, Bombay for Mumbai…).
 *
 * Shards are keyed by the first two characters of the normalised
 * name, so a search downloads exactly one small file (and the
 * service worker's runtime cache keeps it for offline reuse — the
 * shards are deliberately NOT in the app-shell precache). The
 * hand-checked PLACES in places.js are searched first by the caller
 * and always take precedence; this index is the long tail.
 *
 * Each hit carries the place's IANA zone from GeoNames; the actual
 * UTC offset for a birth date is still derived by js/tz.js from that
 * zone (historical rules included). The `tz` number returned here is
 * only the standard-offset fallback label, mirroring places.js.
 */
import { tzOffsetMinutesFor } from "./tz.js";

/** Lowercase, strip diacritics and spaces, drop leading punctuation. */
export function normPlaceName(s) {
  return (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^[^a-z0-9]+/, "")
    .replace(/\s+/g, "");
}

function shardKey(normed) {
  return (normed.slice(0, 2).replace(/[^a-z0-9]/g, "_") + "__").slice(0, 2);
}

const shardCache = new Map();
function loadShard(key) {
  if (!shardCache.has(key)) {
    shardCache.set(
      key,
      fetch(`data/places/${key}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    );
  }
  return shardCache.get(key);
}

const stdOffsetCache = new Map();
function standardOffset(iana) {
  if (!stdOffsetCache.has(iana)) {
    const jan = tzOffsetMinutesFor(iana, 2000, 1, 15, 12, 0);
    const jul = tzOffsetMinutesFor(iana, 2000, 7, 15, 12, 0);
    const vals = [jan, jul].filter((v) => v !== null);
    stdOffsetCache.set(iana, vals.length ? Math.min(...vals) : 330);
  }
  return stdOffsetCache.get(iana);
}

/**
 * Search the gazetteer for `query` (needs >= 2 normalised chars).
 * Returns up to `limit` hits shaped like places.js entries:
 * { name, state, lat, lon, tz, iana, source: "geonames" }.
 * Prefix matches rank above contains matches; within a rank, the
 * larger population wins. Duplicate rows (a place indexed under
 * several of its own alternate names) collapse to one hit.
 */
export async function searchGazetteer(query, limit = 8) {
  const q = normPlaceName(query);
  if (q.length < 2) return [];
  const doc = await loadShard(shardKey(q));
  if (!doc || !Array.isArray(doc.places)) return [];
  const seen = new Set();
  const hits = [];
  for (const row of doc.places) {
    const name = row[0];
    const region = doc.r[row[1]];
    const lat = row[2];
    const lon = row[3];
    const iana = doc.z[row[4]];
    const pop = row[5];
    let rank = -1;
    if (normPlaceName(name).startsWith(q)) rank = 0;
    else if (row[6] && normPlaceName(row[6]).startsWith(q)) rank = 0;
    else if (normPlaceName(name).includes(q)) rank = 1;
    else if (row[6] && normPlaceName(row[6]).includes(q)) rank = 1;
    if (rank < 0) continue;
    const k = `${name}|${region}|${lat}|${lon}`;
    if (seen.has(k)) continue;
    seen.add(k);
    hits.push({ name, state: region, lat, lon, iana, pop, rank });
  }
  hits.sort((a, b) => a.rank - b.rank || b.pop - a.pop);
  return hits.slice(0, limit).map((h) => ({
    name: h.name,
    state: h.state,
    lat: h.lat,
    lon: h.lon,
    tz: standardOffset(h.iana),
    iana: h.iana,
    source: "geonames",
  }));
}
