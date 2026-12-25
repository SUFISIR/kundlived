/**
 * vastu.js — Vastu room/direction checker (pure, no DOM).
 *
 * Honesty rules (KundliVed research 2026-12-24, reel-methods report §7):
 * classical Vastu texts are architecture treatises, not birth-chart texts.
 * The directional themes (Agni/fire in the south-east, water in the
 * north-east, Kubera in the north, heavy earth in the south-west, door
 * padas) belong to the classical Vastu-purusha tradition of Varahamihira's
 * Brihat Samhita (Vastu-vidya chapter, 52 or 53 by edition) and the
 * Mayamata / Manasara tradition. The specific room-by-room placements
 * below are, as stated, modern convention applications of those themes —
 * no verse for an individual room rule was verified in our research, and
 * each rule says so. Nothing here is a score, and no suggestion ever
 * involves demolition, construction, or buying a product: suggestions are
 * limited to rearranging how existing rooms are used.
 */

export const SOURCES = [
  "Varahamihira, Brihat Samhita, Vastu-vidya chapter (52 or 53 by edition) — 81/64-pada grids, door padas, directional deities (research report 2026-12-24, §7).",
  "Mayamata (36 ch., South Indian, date disputed 9th–12th c.) and Manasara (70 ch.) — classical Vastu treatise tradition (research report 2026-12-24, §7).",
  "Room-by-room placements in this module: modern convention applying the classical directional themes; no individual room verse was verified in KundliVed research, so none is cited.",
];

/** 16 zones, clockwise from true north. centreDeg is the zone centre. */
export const DIRECTIONS = [
  { code: "N", name: "North", centreDeg: 0 },
  { code: "NNE", name: "North-north-east", centreDeg: 22.5 },
  { code: "NE", name: "North-east", centreDeg: 45 },
  { code: "ENE", name: "East-north-east", centreDeg: 67.5 },
  { code: "E", name: "East", centreDeg: 90 },
  { code: "ESE", name: "East-south-east", centreDeg: 112.5 },
  { code: "SE", name: "South-east", centreDeg: 135 },
  { code: "SSE", name: "South-south-east", centreDeg: 157.5 },
  { code: "S", name: "South", centreDeg: 180 },
  { code: "SSW", name: "South-south-west", centreDeg: 202.5 },
  { code: "SW", name: "South-west", centreDeg: 225 },
  { code: "WSW", name: "West-south-west", centreDeg: 247.5 },
  { code: "W", name: "West", centreDeg: 270 },
  { code: "WNW", name: "West-north-west", centreDeg: 292.5 },
  { code: "NW", name: "North-west", centreDeg: 315 },
  { code: "NNW", name: "North-north-west", centreDeg: 337.5 },
];

const BY_CODE = Object.fromEntries(DIRECTIONS.map((d) => [d.code, d]));
const ZONE_WIDTH = 360 / 16; // 22.5 degrees

/**
 * Which 16-zone direction a bearing falls in. Bearings are degrees
 * clockwise from true north (compass convention); any finite number is
 * accepted and normalised. Zone boundaries sit half a zone (11.25°)
 * either side of each centre, so 11.25° is already NNE, not N.
 */
export function directionOf(degrees) {
  if (typeof degrees !== "number" || !Number.isFinite(degrees)) {
    throw new TypeError(`directionOf: degrees must be a finite number, got ${JSON.stringify(degrees)}`);
  }
  const deg = ((degrees % 360) + 360) % 360;
  const index = Math.floor(((deg + ZONE_WIDTH / 2) % 360) / ZONE_WIDTH);
  const zone = DIRECTIONS[index];
  let offset = deg - zone.centreDeg;
  if (offset > 180) offset -= 360;
  if (offset < -180) offset += 360;
  return { ...zone, degrees: deg, offsetFromCentre: offset };
}

const NAME_TO_CODE = {};
for (const d of DIRECTIONS) {
  NAME_TO_CODE[d.code.toLowerCase()] = d.code;
  NAME_TO_CODE[d.name.toLowerCase()] = d.code;
  NAME_TO_CODE[d.name.toLowerCase().replace(/-/g, "")] = d.code;
  NAME_TO_CODE[d.name.toLowerCase().replace(/-/g, " ")] = d.code;
}
NAME_TO_CODE["centre"] = "C";
NAME_TO_CODE["center"] = "C";
NAME_TO_CODE["c"] = "C";
NAME_TO_CODE["brahmasthan"] = "C";

/** Normalise a zone input: code/name string, "centre", or bearing degrees. */
export function normalizeZone(zone) {
  if (typeof zone === "number") return directionOf(zone).code;
  if (typeof zone === "string") {
    const code = NAME_TO_CODE[zone.trim().toLowerCase()];
    if (code) return code;
  }
  throw new TypeError(
    `Unknown direction/zone ${JSON.stringify(zone)}. Use a code like "SE", a name like "south-east", "centre", or bearing degrees from true north.`
  );
}

const zoneName = (code) => (code === "C" ? "Centre (Brahmasthan)" : BY_CODE[code].name);

// Source-label builders. A "classical-theme" rule rests on a directional
// theme of the classical texts; the room placement itself is still a
// modern convention application, and the label says both halves.
const classicalTheme = (theme) =>
  `Classical directional theme: ${theme} (Vastu-purusha tradition — Brihat Samhita, Vastu-vidya ch. 52/53 by edition; Mayamata/Manasara tradition). ` +
  "This room placement is a modern convention application of that theme; no verse for it was verified in KundliVed research (2026-12-24).";
const modern = (note) =>
  `Modern convention${note ? ` (${note})` : ""}; no classical verse for this room rule was verified in KundliVed research (2026-12-24).`;

/**
 * Room-zone rules. favourable/avoid list 16-zone codes (the 8 main
 * directions plus their neighbouring half-zones where the convention
 * extends); "C" is the centre. A zone in neither list is neutral.
 * There is deliberately no numeric score anywhere in this module.
 */
export const VASTU_RULES = [
  {
    room: "kitchen", label: "Kitchen",
    favourable: ["SE", "ESE", "SSE"],
    avoid: ["NE", "NNE", "ENE", "SW", "SSW", "WSW", "C"],
    element: "Fire (Agni)",
    reason: "Cooking is the fire activity of the house, and the south-east is Agni's quarter in the classical directional scheme; the north-east is the water quarter, the opposite element.",
    suggestion: "If another room sits in the south-east, consider swapping room uses so cooking happens there; at minimum keep the stove on the south-east side of the existing kitchen.",
    sourceKind: "classical-theme",
    source: classicalTheme("Agni (fire) in the south-east"),
  },
  {
    room: "masterBedroom", label: "Master bedroom",
    favourable: ["SW", "SSW", "WSW"],
    avoid: ["NE", "NNE", "ENE", "SE", "C"],
    element: "Earth",
    reason: "The south-west is the heavy, earth quarter, traditionally given to the head of the household for stability and rest; the light north-east is kept open and unburdened.",
    suggestion: "If the south-west room is used for something lighter, consider swapping uses so the main bedroom is there; place the bed toward the south-west wall of the room you have.",
    sourceKind: "classical-theme",
    source: classicalTheme("heavy earth quarter in the south-west, light north-east kept open"),
  },
  {
    room: "bedroom", label: "Bedroom (other)",
    favourable: ["S", "SSW", "W", "WNW", "NW"],
    avoid: ["NE", "NNE", "ENE", "C"],
    element: "Earth / air",
    reason: "Sleeping rooms are conventionally placed in the heavier southern and western half, keeping the north-east light and open.",
    suggestion: "If a bedroom is in the north-east, consider using that room for sitting or study instead and sleeping in a southern or western room.",
    sourceKind: "modern-convention",
    source: modern("extends the south-west earth theme to other bedrooms"),
  },
  {
    room: "pooja", label: "Pooja / prayer room",
    favourable: ["NE", "NNE", "ENE"],
    avoid: ["S", "SSW", "SW", "SE", "C"],
    element: "Water / ether",
    reason: "The north-east is the quarter of Ishana, traditionally the most open and light part of the plot, and is given to prayer and quiet sitting.",
    suggestion: "A full room is not required: a clean, quiet corner in the north-east of the house serves the same use; avoid placing it under stairs or beside a toilet if you can choose.",
    sourceKind: "classical-theme",
    source: classicalTheme("Ishana in the north-east, kept open and light"),
  },
  {
    room: "toilet", label: "Toilet",
    favourable: ["NW", "WNW", "NNW", "W"],
    avoid: ["NE", "NNE", "ENE", "SW", "SSW", "SE", "C"],
    element: "Air (Vayu)",
    reason: "Waste and drainage are conventionally put in the north-west, Vayu's quarter, away from the north-east water/prayer quarter and the centre.",
    suggestion: "Plumbing rarely moves; the practical step is use — keep the door closed, ventilate well, and do not store prayer or food items in or beside it.",
    sourceKind: "modern-convention",
    source: modern("north-west placement is the common modern rule; classical texts do not treat the modern flush toilet"),
  },
  {
    room: "bathroom", label: "Bathroom (bathing)",
    favourable: ["E", "ENE", "N", "NNE"],
    avoid: ["SW", "SSW", "WSW", "C"],
    element: "Water",
    reason: "Bathing uses water, so it is conventionally kept toward the eastern/northern side rather than the heavy south-west.",
    suggestion: "If the bathroom is in the south-west, keep it dry and ventilated and avoid storing heavy items there; no structural change is suggested.",
    sourceKind: "modern-convention",
    source: modern(),
  },
  {
    room: "entrance", label: "Main entrance",
    favourable: ["N", "NNE", "NE", "ENE", "E"],
    avoid: ["SW", "SSW"],
    element: "—",
    reason: "Classical texts divide each wall into padas (segments) and judge the door by which pada it falls in, not by the side alone; northern and eastern doors are the common favourable convention, and a south-west door is the one most often avoided. Other sides are neutral here because the pada position matters more than the side.",
    suggestion: "Keep the entrance clear, well lit and easy to open fully; if you know the door's pada (1–9 along its wall), record it — this checker does not score padas, because the pada tables were not verified in our research.",
    sourceKind: "classical-theme",
    source: classicalTheme("door padas on each wall (Brihat Samhita Vastu-vidya)"),
  },
  {
    room: "livingRoom", label: "Living room",
    favourable: ["N", "NNE", "NE", "ENE", "E"],
    avoid: ["SW", "C"],
    element: "Air / ether",
    reason: "The shared, active room is conventionally placed toward the light northern and eastern side, leaving the south-west for rest and weight.",
    suggestion: "If the living room is in the south-west, consider swapping its use with a northern or eastern room; otherwise seat guests facing north or east where the layout allows.",
    sourceKind: "modern-convention",
    source: modern(),
  },
  {
    room: "study", label: "Study / work room",
    favourable: ["W", "WNW", "WSW", "SW"],
    avoid: ["SE", "SSE", "C"],
    element: "Earth / air",
    reason: "Study is conventionally placed in the west or south-west, the steady half of the house, away from the fire quarter.",
    suggestion: "If the study is in the south-east, a desk facing east or north in a western room is the usual rearrangement; a quiet corner serves if a whole room cannot change use.",
    sourceKind: "modern-convention",
    source: modern(),
  },
  {
    room: "cashLocker", label: "Cash locker / safe",
    favourable: ["N", "NNE"],
    avoid: ["S", "SSW", "SE", "C"],
    element: "Kubera (north)",
    reason: "The north is Kubera's quarter, traditionally linked with stored wealth; a locker is a modern object placed by that theme.",
    suggestion: "Move the locker (it is furniture, not structure) to a northern room or the north wall of its room, opening toward the north if the design allows.",
    sourceKind: "classical-theme",
    source: classicalTheme("Kubera in the north"),
  },
  {
    room: "water", label: "Water storage / tank",
    favourable: ["NE", "NNE", "ENE", "N", "E"],
    avoid: ["SE", "SSE", "ESE", "S", "SW", "C"],
    element: "Water",
    reason: "Stored water belongs to the north-east water quarter and is kept away from the south-east fire quarter, the opposite element.",
    suggestion: "Movable water storage can be shifted toward the north-east; fixed tanks stay — keep the area clean and do not store fuel or fire items beside them.",
    sourceKind: "classical-theme",
    source: classicalTheme("water in the north-east, fire in the south-east"),
  },
  {
    room: "heavyStorage", label: "Heavy storage",
    favourable: ["SW", "SSW", "WSW", "S", "W"],
    avoid: ["NE", "NNE", "ENE", "N", "E", "C"],
    element: "Earth",
    reason: "Weight is conventionally loaded onto the south-west earth quarter so the north-east stays light and open.",
    suggestion: "Move heavy stored items to a southern or western room and keep the north-east and centre as light and clear as daily use allows.",
    sourceKind: "classical-theme",
    source: classicalTheme("heavy earth quarter in the south-west, centre and north-east kept light"),
  },
  {
    room: "dining", label: "Dining room",
    favourable: ["W", "WNW", "E", "ENE"],
    avoid: ["SW", "C"],
    element: "—",
    reason: "Eating is conventionally placed west (near the kitchen's fire side without being in it) or east; it is a light, shared activity, not a heavy south-west one.",
    suggestion: "If dining happens in the south-west, consider eating in a western or eastern room; facing east while eating is the common convention.",
    sourceKind: "modern-convention",
    source: modern(),
  },
  {
    room: "staircase", label: "Staircase",
    favourable: ["S", "SSW", "W", "WSW", "SW"],
    avoid: ["NE", "NNE", "ENE", "C"],
    element: "Earth",
    reason: "A staircase is heavy structure, so it follows the heavy southern/western convention and is kept out of the light north-east and the centre.",
    suggestion: "Stairs do not move; the practical step is to keep the space under them for storage only, not for prayer, study or sleeping.",
    sourceKind: "modern-convention",
    source: modern("heavy-structure placement follows the earth-quarter theme"),
  },
  {
    room: "childrenBedroom", label: "Children's bedroom",
    favourable: ["W", "WNW", "NW", "NNW"],
    avoid: ["NE", "C"],
    element: "Air",
    reason: "Children's rooms are conventionally placed in the west or north-west, between the master bedroom's south-west and the light north-east.",
    suggestion: "If the children's room is in the north-east, consider swapping its use with a western room; otherwise keep the study corner toward the west of the room.",
    sourceKind: "modern-convention",
    source: modern(),
  },
];

const RULE_BY_ROOM = Object.fromEntries(VASTU_RULES.map((r) => [r.room, r]));

const ROOM_ALIASES = {
  master_bedroom: "masterBedroom", "master-bedroom": "masterBedroom", masterbedroom: "masterBedroom",
  poojaroom: "pooja", prayer: "pooja", prayerroom: "pooja", mandir: "pooja",
  living: "livingRoom", living_room: "livingRoom", "living-room": "livingRoom", livingroom: "livingRoom",
  locker: "cashLocker", safe: "cashLocker", cash_locker: "cashLocker", cashlocker: "cashLocker",
  watertank: "water", water_tank: "water", waterstorage: "water",
  storage: "heavyStorage", heavy_storage: "heavyStorage", heavystorage: "heavyStorage", storeroom: "heavyStorage",
  maindoor: "entrance", main_door: "entrance", door: "entrance", entry: "entrance",
  kidsbedroom: "childrenBedroom", children_bedroom: "childrenBedroom", childrensbedroom: "childrenBedroom",
  wc: "toilet", bath: "bathroom",
};

function resolveRoom(key) {
  if (typeof key !== "string" || !key.trim()) {
    throw new TypeError(`Room name must be a non-empty string, got ${JSON.stringify(key)}`);
  }
  const trimmed = key.trim();
  if (RULE_BY_ROOM[trimmed]) return trimmed;
  const alias = ROOM_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  throw new TypeError(
    `Unknown room "${key}". Known rooms: ${VASTU_RULES.map((r) => r.room).join(", ")} (aliases like "living", "safe", "mainDoor" also work).`
  );
}

/**
 * Evaluate a house layout against VASTU_RULES.
 *
 * input: {
 *   facing?: direction the house faces (code, name, or bearing degrees),
 *   rooms: { kitchen: "SE", pooja: "NE", ... }  // zone of each room,
 *          // measured from the house centre toward true north;
 *          // a bearing in degrees or "centre" is also accepted per room
 *   entrancePada?: 1..9  // recorded for guidance; not scored (see rule)
 * }
 *
 * Returns per-room verdicts ("aligned" | "neutral" | "against") with the
 * rule's source label and a usage-rearrangement suggestion, plus counts.
 * There is no overall score: a single number would be a modern invention
 * dressed as classical (research report §7).
 */
export function evaluateVastu(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("evaluateVastu: input must be an object like { facing: 'E', rooms: { kitchen: 'SE' } }");
  }
  const { facing, rooms, entrancePada } = input;
  if (!rooms || typeof rooms !== "object" || Array.isArray(rooms) || Object.keys(rooms).length === 0) {
    throw new TypeError("evaluateVastu: rooms must be a non-empty object like { kitchen: 'SE', pooja: 'NE' }");
  }
  let facingInfo = null;
  if (facing !== undefined && facing !== null) {
    const code = normalizeZone(facing);
    if (code === "C") throw new TypeError("evaluateVastu: facing cannot be the centre; give a direction.");
    facingInfo = { code, name: BY_CODE[code].name };
  }
  if (entrancePada !== undefined && entrancePada !== null) {
    if (!Number.isInteger(entrancePada) || entrancePada < 1 || entrancePada > 9) {
      throw new TypeError(`evaluateVastu: entrancePada must be an integer 1–9, got ${JSON.stringify(entrancePada)}`);
    }
  }

  const seen = new Set();
  const results = [];
  for (const [key, zoneInput] of Object.entries(rooms)) {
    const room = resolveRoom(key);
    if (seen.has(room)) throw new TypeError(`evaluateVastu: room "${room}" was given twice (check aliases).`);
    seen.add(room);
    const rule = RULE_BY_ROOM[room];
    const zone = normalizeZone(zoneInput);
    const verdict = rule.favourable.includes(zone)
      ? "aligned"
      : rule.avoid.includes(zone)
        ? "against"
        : "neutral";
    results.push({
      room,
      label: rule.label,
      zone,
      zoneName: zoneName(zone),
      verdict,
      favourable: [...rule.favourable],
      avoid: [...rule.avoid],
      element: rule.element,
      reason: rule.reason,
      suggestion: verdict === "aligned"
        ? "Already in the conventional zone; no change suggested."
        : rule.suggestion,
      source: rule.source,
      sourceKind: rule.sourceKind,
    });
  }

  const counts = { aligned: 0, neutral: 0, against: 0 };
  for (const r of results) counts[r.verdict]++;

  const notes = [
    "Zones are read from the house centre toward true north; a magnetic-compass reading can differ from true north by your local declination.",
    "No overall score is given: a Vastu score is a modern invention, not a classical measure (research report 2026-12-24, §7).",
    "Suggestions are limited to rearranging how existing rooms are used. This checker never advises demolition, construction, or buying any product, and it does not replace building codes, fire safety, or structural advice.",
    "Classical Vastu is an architecture tradition; it is not computed from a birth chart, and fortune or health outcomes are not claimed here.",
  ];
  if (facingInfo) {
    notes.push(
      `House facing ${facingInfo.name} (${facingInfo.code}) is recorded for context; room verdicts depend on each room's own zone, not on the facing alone.`
    );
  }
  if (entrancePada !== undefined && entrancePada !== null) {
    notes.push(
      `Entrance pada ${entrancePada} of 9 recorded. Classical texts judge doors by pada, but the pada tables were not verified in KundliVed research, so the pada is guidance only and does not change any verdict here.`
    );
  }

  return {
    facing: facingInfo,
    entrancePada: entrancePada ?? null,
    results,
    counts,
    notes,
    sources: SOURCES,
  };
}
