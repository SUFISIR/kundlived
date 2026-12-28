/**
 * zodiac-wheel.js — interactive rashi wheel (2035 terminal, Phase B).
 *
 * Standard sign facts only (ruler / element / conventional tropical
 * dates). The static SVG + Aries details in index.html work without JS;
 * this module adds selection (click + keyboard), details updates and
 * zoom. All DOM updates use textContent — no HTML is built from data.
 * Sign names follow the UI language via the existing i18n name arrays;
 * ruler/element words are translated for hi/mr/ta below.
 */
import { SIGNS_BY_LANG, PLANETS_BY_LANG } from "./i18n.js";

const SIGNS = [
  { en: "Aries", glyph: "♈", ruler: "Mars", element: "Fire", dates: "21 Mar – 19 Apr" },
  { en: "Taurus", glyph: "♉", ruler: "Venus", element: "Earth", dates: "20 Apr – 20 May" },
  { en: "Gemini", glyph: "♊", ruler: "Mercury", element: "Air", dates: "21 May – 20 Jun" },
  { en: "Cancer", glyph: "♋", ruler: "Moon", element: "Water", dates: "21 Jun – 22 Jul" },
  { en: "Leo", glyph: "♌", ruler: "Sun", element: "Fire", dates: "23 Jul – 22 Aug" },
  { en: "Virgo", glyph: "♍", ruler: "Mercury", element: "Earth", dates: "23 Aug – 22 Sep" },
  { en: "Libra", glyph: "♎", ruler: "Venus", element: "Air", dates: "23 Sep – 22 Oct" },
  { en: "Scorpio", glyph: "♏", ruler: "Mars", element: "Water", dates: "23 Oct – 21 Nov" },
  { en: "Sagittarius", glyph: "♐", ruler: "Jupiter", element: "Fire", dates: "22 Nov – 21 Dec" },
  { en: "Capricorn", glyph: "♑", ruler: "Saturn", element: "Earth", dates: "22 Dec – 19 Jan" },
  { en: "Aquarius", glyph: "♒", ruler: "Saturn", element: "Air", dates: "20 Jan – 18 Feb" },
  { en: "Pisces", glyph: "♓", ruler: "Jupiter", element: "Water", dates: "19 Feb – 20 Mar" },
];
const ELEMENTS = {
  hi: { Fire: "अग्नि", Earth: "पृथ्वी", Air: "वायु", Water: "जल" },
  mr: { Fire: "अग्नी", Earth: "पृथ्वी", Air: "वायू", Water: "जल" },
  ta: { Fire: "நெருப்பு", Earth: "நிலம்", Air: "காற்று", Water: "நீர்" },
};

const wheel = document.getElementById("zodiacWheel");
if (wheel) {
  const segs = [...wheel.querySelectorAll(".zw-seg")];
  const nameEl = document.getElementById("zodiacSignName");
  const rulerEl = document.getElementById("zodiacRulerVal");
  const elementEl = document.getElementById("zodiacElementVal");
  const datesEl = document.getElementById("zodiacDatesVal");
  const hubGlyph = document.getElementById("zodiacHubGlyph");
  let selected = 0;
  let zoom = 1;

  const lang = () => {
    const l = document.documentElement.lang;
    return SIGNS_BY_LANG[l] ? l : "en";
  };

  function paint() {
    const s = SIGNS[selected];
    const l = lang();
    const local = l === "en" ? s.en : SIGNS_BY_LANG[l][selected];
    segs.forEach((seg, i) => {
      seg.setAttribute("aria-selected", String(i === selected));
      seg.tabIndex = i === selected ? 0 : -1;
    });
    if (nameEl) nameEl.textContent =
      l === "en" ? `${s.glyph} ${s.en}` : `${s.glyph} ${local} · ${s.en}`;
    if (rulerEl) rulerEl.textContent =
      l === "en" ? s.ruler : (PLANETS_BY_LANG[l]?.[s.ruler] || s.ruler);
    if (elementEl) elementEl.textContent =
      l === "en" ? s.element : (ELEMENTS[l]?.[s.element] || s.element);
    if (datesEl) datesEl.textContent = s.dates;
    if (hubGlyph) hubGlyph.textContent = s.glyph;
  }

  function select(i, focus = false) {
    selected = ((i % 12) + 12) % 12;
    paint();
    if (focus) segs[selected].focus();
  }

  segs.forEach((seg, i) => {
    seg.addEventListener("click", () => select(i));
    seg.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(i); }
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); select(i + 1, true); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); select(i - 1, true); }
      else if (e.key === "Home") { e.preventDefault(); select(0, true); }
      else if (e.key === "End") { e.preventDefault(); select(11, true); }
    });
  });

  function applyZoom() {
    const size = 400 / zoom;
    const off = (400 - size) / 2;
    wheel.setAttribute("viewBox", `${off} ${off} ${size} ${size}`);
  }
  const zoomIn = document.getElementById("zodiacZoomIn");
  const zoomOut = document.getElementById("zodiacZoomOut");
  const zoomReset = document.getElementById("zodiacZoomReset");
  for (const b of [zoomIn, zoomOut, zoomReset]) if (b) b.disabled = false;
  zoomIn?.addEventListener("click", () => { zoom = Math.min(2.5, zoom * 1.25); applyZoom(); });
  zoomOut?.addEventListener("click", () => { zoom = Math.max(1, zoom / 1.25); applyZoom(); });
  zoomReset?.addEventListener("click", () => { zoom = 1; applyZoom(); });

  // Repaint names when the UI language changes (app.js sets <html lang>).
  new MutationObserver(paint).observe(document.documentElement,
    { attributes: true, attributeFilter: ["lang"] });
  paint();
}
