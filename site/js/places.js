/**
 * places.js — starter gazetteer (India first).
 *
 * Each place: name, state, latitude, longitude, standard timezone
 * offset in minutes east of UTC, and its IANA timezone name. The
 * `iana` name is what the forms actually use: the offset for the
 * birth date is derived from the IANA tz database (js/tz.js), so
 * daylight-saving and historical rules — including India's wartime
 * UTC+6:30 periods in 1941–45 — are applied correctly for the date
 * entered. `tz` remains only as the standard-offset fallback label.
 *
 * The list is deliberately small and hand-checked; it is designed to
 * grow. Any place not listed can still be used via manual lat/lon.
 */
export const PLACES = [
  { name: "Hisar", state: "Haryana", lat: 29.1492, lon: 75.7217, tz: 330, iana: "Asia/Kolkata" },
  { name: "Rohtak", state: "Haryana", lat: 28.8955, lon: 76.6066, tz: 330, iana: "Asia/Kolkata" },
  { name: "Karnal", state: "Haryana", lat: 29.6857, lon: 76.9905, tz: 330, iana: "Asia/Kolkata" },
  { name: "Panipat", state: "Haryana", lat: 29.3909, lon: 76.9635, tz: 330, iana: "Asia/Kolkata" },
  { name: "Ambala", state: "Haryana", lat: 30.3782, lon: 76.7767, tz: 330, iana: "Asia/Kolkata" },
  { name: "Gurugram", state: "Haryana", lat: 28.4595, lon: 77.0266, tz: 330, iana: "Asia/Kolkata" },
  { name: "Faridabad", state: "Haryana", lat: 28.4089, lon: 77.3178, tz: 330, iana: "Asia/Kolkata" },
  { name: "Sonipat", state: "Haryana", lat: 28.9931, lon: 77.0151, tz: 330, iana: "Asia/Kolkata" },
  { name: "Bhiwani", state: "Haryana", lat: 28.7930, lon: 76.1397, tz: 330, iana: "Asia/Kolkata" },
  { name: "Sirsa", state: "Haryana", lat: 29.5321, lon: 75.0316, tz: 330, iana: "Asia/Kolkata" },
  { name: "Jind", state: "Haryana", lat: 29.3163, lon: 76.3149, tz: 330, iana: "Asia/Kolkata" },
  { name: "Kurukshetra", state: "Haryana", lat: 29.9695, lon: 76.8783, tz: 330, iana: "Asia/Kolkata" },
  { name: "Delhi", state: "Delhi", lat: 28.6139, lon: 77.2090, tz: 330, iana: "Asia/Kolkata" },
  { name: "Mumbai", state: "Maharashtra", lat: 19.0760, lon: 72.8777, tz: 330, iana: "Asia/Kolkata" },
  { name: "Pune", state: "Maharashtra", lat: 18.5204, lon: 73.8567, tz: 330, iana: "Asia/Kolkata" },
  { name: "Nagpur", state: "Maharashtra", lat: 21.1458, lon: 79.0882, tz: 330, iana: "Asia/Kolkata" },
  { name: "Nashik", state: "Maharashtra", lat: 19.9975, lon: 73.7898, tz: 330, iana: "Asia/Kolkata" },
  { name: "Aurangabad", state: "Maharashtra", lat: 19.8762, lon: 75.3433, tz: 330, iana: "Asia/Kolkata" },
  { name: "Solapur", state: "Maharashtra", lat: 17.6599, lon: 74.9064, tz: 330, iana: "Asia/Kolkata" },
  { name: "Kolkata", state: "West Bengal", lat: 22.5726, lon: 88.3639, tz: 330, iana: "Asia/Kolkata" },
  { name: "Howrah", state: "West Bengal", lat: 22.5958, lon: 88.2636, tz: 330, iana: "Asia/Kolkata" },
  { name: "Chennai", state: "Tamil Nadu", lat: 13.0827, lon: 80.2707, tz: 330, iana: "Asia/Kolkata" },
  { name: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lon: 76.9558, tz: 330, iana: "Asia/Kolkata" },
  { name: "Madurai", state: "Tamil Nadu", lat: 9.9252, lon: 78.1198, tz: 330, iana: "Asia/Kolkata" },
  { name: "Bengaluru", state: "Karnataka", lat: 12.9716, lon: 77.5946, tz: 330, iana: "Asia/Kolkata" },
  { name: "Hyderabad", state: "Telangana", lat: 17.3850, lon: 78.4867, tz: 330, iana: "Asia/Kolkata" },
  { name: "Ahmedabad", state: "Gujarat", lat: 23.0225, lon: 72.5714, tz: 330, iana: "Asia/Kolkata" },
  { name: "Surat", state: "Gujarat", lat: 21.1702, lon: 72.8311, tz: 330, iana: "Asia/Kolkata" },
  { name: "Vadodara", state: "Gujarat", lat: 22.3072, lon: 73.1812, tz: 330, iana: "Asia/Kolkata" },
  { name: "Rajkot", state: "Gujarat", lat: 22.3039, lon: 70.8022, tz: 330, iana: "Asia/Kolkata" },
  { name: "Jaipur", state: "Rajasthan", lat: 26.9124, lon: 75.7873, tz: 330, iana: "Asia/Kolkata" },
  { name: "Jodhpur", state: "Rajasthan", lat: 26.2389, lon: 73.0243, tz: 330, iana: "Asia/Kolkata" },
  { name: "Kota", state: "Rajasthan", lat: 25.2138, lon: 75.8648, tz: 330, iana: "Asia/Kolkata" },
  { name: "Lucknow", state: "Uttar Pradesh", lat: 26.8467, lon: 80.9462, tz: 330, iana: "Asia/Kolkata" },
  { name: "Kanpur", state: "Uttar Pradesh", lat: 26.4499, lon: 80.3319, tz: 330, iana: "Asia/Kolkata" },
  { name: "Agra", state: "Uttar Pradesh", lat: 27.1767, lon: 78.0081, tz: 330, iana: "Asia/Kolkata" },
  { name: "Varanasi", state: "Uttar Pradesh", lat: 25.3176, lon: 82.9739, tz: 330, iana: "Asia/Kolkata" },
  { name: "Prayagraj", state: "Uttar Pradesh", lat: 25.4358, lon: 81.8463, tz: 330, iana: "Asia/Kolkata" },
  { name: "Meerut", state: "Uttar Pradesh", lat: 28.9845, lon: 77.7064, tz: 330, iana: "Asia/Kolkata" },
  { name: "Ghaziabad", state: "Uttar Pradesh", lat: 28.6692, lon: 77.4538, tz: 330, iana: "Asia/Kolkata" },
  { name: "Gorakhpur", state: "Uttar Pradesh", lat: 26.7606, lon: 83.3732, tz: 330, iana: "Asia/Kolkata" },
  { name: "Patna", state: "Bihar", lat: 25.5941, lon: 85.1376, tz: 330, iana: "Asia/Kolkata" },
  { name: "Indore", state: "Madhya Pradesh", lat: 22.7196, lon: 75.8577, tz: 330, iana: "Asia/Kolkata" },
  { name: "Bhopal", state: "Madhya Pradesh", lat: 23.2599, lon: 77.4126, tz: 330, iana: "Asia/Kolkata" },
  { name: "Jabalpur", state: "Madhya Pradesh", lat: 23.1815, lon: 79.9864, tz: 330, iana: "Asia/Kolkata" },
  { name: "Gwalior", state: "Madhya Pradesh", lat: 26.2183, lon: 78.1828, tz: 330, iana: "Asia/Kolkata" },
  { name: "Amritsar", state: "Punjab", lat: 31.6340, lon: 74.8723, tz: 330, iana: "Asia/Kolkata" },
  { name: "Ludhiana", state: "Punjab", lat: 30.9010, lon: 75.8573, tz: 330, iana: "Asia/Kolkata" },
  { name: "Chandigarh", state: "Chandigarh", lat: 30.7333, lon: 76.7794, tz: 330, iana: "Asia/Kolkata" },
  { name: "Ranchi", state: "Jharkhand", lat: 23.3441, lon: 85.3096, tz: 330, iana: "Asia/Kolkata" },
  { name: "Dhanbad", state: "Jharkhand", lat: 23.7957, lon: 86.4304, tz: 330, iana: "Asia/Kolkata" },
  { name: "Bhubaneswar", state: "Odisha", lat: 20.2961, lon: 85.8245, tz: 330, iana: "Asia/Kolkata" },
  { name: "Raipur", state: "Chhattisgarh", lat: 21.2514, lon: 81.6296, tz: 330, iana: "Asia/Kolkata" },
  { name: "Guwahati", state: "Assam", lat: 26.1445, lon: 91.7362, tz: 330, iana: "Asia/Kolkata" },
  { name: "Vijayawada", state: "Andhra Pradesh", lat: 16.5062, lon: 80.6480, tz: 330, iana: "Asia/Kolkata" },
  { name: "Guntur", state: "Andhra Pradesh", lat: 16.3067, lon: 80.4365, tz: 330, iana: "Asia/Kolkata" },
  { name: "Thiruvananthapuram", state: "Kerala", lat: 8.5241, lon: 76.9366, tz: 330, iana: "Asia/Kolkata" },
  { name: "Kochi", state: "Kerala", lat: 9.9312, lon: 76.2673, tz: 330, iana: "Asia/Kolkata" },
  { name: "Srinagar", state: "Jammu & Kashmir", lat: 34.0837, lon: 74.7973, tz: 330, iana: "Asia/Kolkata" },
  { name: "Dehradun", state: "Uttarakhand", lat: 30.3165, lon: 78.0322, tz: 330, iana: "Asia/Kolkata" },
  { name: "Shimla", state: "Himachal Pradesh", lat: 31.1048, lon: 77.1734, tz: 330, iana: "Asia/Kolkata" },
  { name: "Panaji", state: "Goa", lat: 15.4909, lon: 73.8278, tz: 330, iana: "Asia/Kolkata" },
  { name: "Imphal", state: "Manipur", lat: 24.8170, lon: 93.9368, tz: 330, iana: "Asia/Kolkata" },
  { name: "Aizawl", state: "Mizoram", lat: 23.7307, lon: 92.7173, tz: 330, iana: "Asia/Kolkata" },
  { name: "Kohima", state: "Nagaland", lat: 25.6751, lon: 94.1086, tz: 330, iana: "Asia/Kolkata" },
  { name: "Itanagar", state: "Arunachal Pradesh", lat: 27.0844, lon: 93.6053, tz: 330, iana: "Asia/Kolkata" },
  { name: "Gangtok", state: "Sikkim", lat: 27.3389, lon: 88.6065, tz: 330, iana: "Asia/Kolkata" },
  { name: "Agartala", state: "Tripura", lat: 23.8315, lon: 91.2868, tz: 330, iana: "Asia/Kolkata" },
  { name: "Shillong", state: "Meghalaya", lat: 25.5788, lon: 91.8933, tz: 330, iana: "Asia/Kolkata" },
  { name: "Puducherry", state: "Puducherry", lat: 11.9416, lon: 79.8083, tz: 330, iana: "Asia/Kolkata" },
  { name: "Port Blair", state: "Andaman & Nicobar", lat: 11.6234, lon: 92.7265, tz: 330, iana: "Asia/Kolkata" },
  // Global / diaspora cities. tz is the STANDARD-time offset in minutes;
  // for places with daylight saving, the Open-Meteo suggestion for the
  // same city (which carries its IANA timezone) is the more exact pick.
  { name: "Toronto", state: "Canada", lat: 43.6532, lon: -79.3832, tz: -300, iana: "America/Toronto" },
  { name: "Calgary", state: "Canada", lat: 51.0447, lon: -114.0719, tz: -420, iana: "America/Edmonton" },
  { name: "Edmonton", state: "Canada", lat: 53.5461, lon: -113.4938, tz: -420, iana: "America/Edmonton" },
  { name: "Vancouver", state: "Canada", lat: 49.2827, lon: -123.1207, tz: -480, iana: "America/Vancouver" },
  { name: "Winnipeg", state: "Canada", lat: 49.8951, lon: -97.1384, tz: -360, iana: "America/Winnipeg" },
  { name: "Montreal", state: "Canada", lat: 45.5017, lon: -73.5673, tz: -300, iana: "America/Toronto" },
  { name: "New York", state: "USA", lat: 40.7128, lon: -74.0060, tz: -300, iana: "America/New_York" },
  { name: "Los Angeles", state: "USA", lat: 34.0522, lon: -118.2437, tz: -480, iana: "America/Los_Angeles" },
  { name: "Chicago", state: "USA", lat: 41.8781, lon: -87.6298, tz: -360, iana: "America/Chicago" },
  { name: "Houston", state: "USA", lat: 29.7604, lon: -95.3698, tz: -360, iana: "America/Chicago" },
  { name: "San Francisco", state: "USA", lat: 37.7749, lon: -122.4194, tz: -480, iana: "America/Los_Angeles" },
  { name: "London", state: "United Kingdom", lat: 51.5074, lon: -0.1278, tz: 0, iana: "Europe/London" },
  { name: "Dubai", state: "UAE", lat: 25.2048, lon: 55.2708, tz: 240, iana: "Asia/Dubai" },
  { name: "Abu Dhabi", state: "UAE", lat: 24.4539, lon: 54.3773, tz: 240, iana: "Asia/Dubai" },
  { name: "Doha", state: "Qatar", lat: 25.2854, lon: 51.5310, tz: 180, iana: "Asia/Qatar" },
  { name: "Kuwait City", state: "Kuwait", lat: 29.3759, lon: 47.9774, tz: 180, iana: "Asia/Kuwait" },
  { name: "Singapore", state: "Singapore", lat: 1.3521, lon: 103.8198, tz: 480, iana: "Asia/Singapore" },
  { name: "Kuala Lumpur", state: "Malaysia", lat: 3.1390, lon: 101.6869, tz: 480, iana: "Asia/Kuala_Lumpur" },
  { name: "Kathmandu", state: "Nepal", lat: 27.7103, lon: 85.3222, tz: 345, iana: "Asia/Kathmandu" },
  { name: "Dhaka", state: "Bangladesh", lat: 23.8103, lon: 90.4125, tz: 360, iana: "Asia/Dhaka" },
  { name: "Colombo", state: "Sri Lanka", lat: 6.9271, lon: 79.8612, tz: 330, iana: "Asia/Colombo" },
  { name: "Sydney", state: "Australia", lat: -33.8688, lon: 151.2093, tz: 600, iana: "Australia/Sydney" },
  { name: "Melbourne", state: "Australia", lat: -37.8136, lon: 144.9631, tz: 600, iana: "Australia/Melbourne" },
  { name: "Auckland", state: "New Zealand", lat: -36.8485, lon: 174.7633, tz: 720, iana: "Pacific/Auckland" },
];

/** Find a place by exact display label "Name, State" or bare name. */
export function findPlace(label) {
  if (!label) return null;
  const t = label.trim().toLowerCase();
  return (
    PLACES.find((p) => `${p.name}, ${p.state}`.toLowerCase() === t) ||
    PLACES.find((p) => p.name.toLowerCase() === t) ||
    EXTRA_PLACES.get(t) ||
    null
  );
}

// Session registry for places picked from the GeoNames gazetteer
// (js/gazetteer.js). A picked place is registered here so findPlace —
// and therefore every form's change handler — resolves it exactly
// like a built-in entry for the rest of the session. Nothing is
// persisted and nothing leaves the device. The curated PLACES above
// are always consulted first and always win.
const EXTRA_PLACES = new Map();
export function registerPlace(p) {
  if (!p || !p.name || !p.state) return;
  const entry = {
    name: p.name, state: p.state, lat: p.lat, lon: p.lon,
    tz: typeof p.tz === "number" ? p.tz : 330,
    iana: p.iana || null, source: p.source || "geonames",
  };
  EXTRA_PLACES.set(`${entry.name}, ${entry.state}`.toLowerCase(), entry);
  const byName = entry.name.toLowerCase();
  if (!EXTRA_PLACES.has(byName)) EXTRA_PLACES.set(byName, entry);
}
