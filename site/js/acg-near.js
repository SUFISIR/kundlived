// KundliVed — Batch 3: astrocartography proximity. Pure geometry
// over the line data visuals.js acgData() already computes (MC/IC
// meridians + ASC/DSC latitude curves). Given a point (a tapped map
// position or a gazetteer city), list every graha line passing
// within `radiusKm` of it, with the great-circle distance.
//
// Distances are to the DRAWN geometry: the meridian itself for
// MC/IC, and the 2°-latitude polyline for ASC/DSC (the same points
// the map renders). Meridian distance is computed against the
// pole-to-pole meridian segment (not the full great circle): when
// the perpendicular foot falls on the anti-meridian side, the
// nearest point of the segment is a pole.

const R_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const unit = (lat, lon) => {
  const f = rad(lat), l = rad(lon);
  return [Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function greatCircleKm(lat1, lon1, lat2, lon2) {
  const p = unit(lat1, lon1), q = unit(lat2, lon2);
  return R_KM * Math.acos(Math.min(1, Math.max(-1, dot(p, q))));
}

// Distance from point (lat, lon) to the meridian segment at
// longitude L (all latitudes at that longitude, pole to pole).
export function meridianDistanceKm(lat, lon, L) {
  const p = unit(lat, lon);
  const n = [-Math.sin(rad(L)), Math.cos(rad(L)), 0]; // great-circle normal
  const d = dot(p, n);
  // Foot of the perpendicular on the full great circle:
  const f = [p[0] - d * n[0], p[1] - d * n[1], p[2] - d * n[2]];
  const towardsL = f[0] * Math.cos(rad(L)) + f[1] * Math.sin(rad(L));
  if (towardsL >= 0) return R_KM * Math.asin(Math.min(1, Math.abs(d)));
  // Foot is on the anti-meridian: nearest segment point is a pole.
  return R_KM * rad(90 - Math.abs(lat));
}

// Distance from p (unit vector) to the great-circle segment a→b.
function segmentDistanceKm(p, a, b) {
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nl = Math.hypot(...n);
  if (nl < 1e-12) return R_KM * Math.acos(Math.min(1, Math.max(-1, dot(p, a))));
  const nn = n.map((x) => x / nl);
  const d = dot(p, nn);
  const f = [p[0] - d * nn[0], p[1] - d * nn[1], p[2] - d * nn[2]];
  const fl = Math.hypot(...f);
  if (fl < 1e-12) return R_KM * Math.PI / 2;
  const fu = f.map((x) => x / fl);
  const ab = dot(a, b);
  if (dot(fu, a) >= ab - 1e-12 && dot(fu, b) >= ab - 1e-12) {
    return R_KM * Math.asin(Math.min(1, Math.abs(d)));
  }
  return R_KM * Math.acos(Math.min(1, Math.max(-1, Math.max(dot(p, a), dot(p, b)))));
}

export function polylineDistanceKm(lat, lon, curve) {
  if (!curve || curve.length === 0) return Infinity;
  const p = unit(lat, lon);
  if (curve.length === 1) return R_KM * Math.acos(Math.min(1, Math.max(-1, dot(p, unit(curve[0].lat, curve[0].lon)))));
  let best = Infinity;
  for (let i = 0; i < curve.length - 1; i++) {
    const d = segmentDistanceKm(p, unit(curve[i].lat, curve[i].lon), unit(curve[i + 1].lat, curve[i + 1].lon));
    if (d < best) best = d;
  }
  return best;
}

// All lines within radiusKm of (lat, lon), nearest first.
export function linesNearPoint(acg, lat, lon, radiusKm = 300) {
  const out = [];
  for (const p of acg.planets) {
    const rows = [
      { name: p.name, kind: "MC", distanceKm: meridianDistanceKm(lat, lon, p.mc) },
      { name: p.name, kind: "IC", distanceKm: meridianDistanceKm(lat, lon, p.ic) },
      { name: p.name, kind: "ASC", distanceKm: polylineDistanceKm(lat, lon, p.ascCurve) },
      { name: p.name, kind: "DSC", distanceKm: polylineDistanceKm(lat, lon, p.dscCurve) },
    ];
    for (const r of rows) {
      if (Number.isFinite(r.distanceKm) && r.distanceKm <= radiusKm) {
        out.push({ ...r, distanceKm: Math.round(r.distanceKm * 10) / 10 });
      }
    }
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm);
}
