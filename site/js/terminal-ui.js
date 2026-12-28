/**
 * terminal-ui.js — floating mobile bottom navigation wiring
 * (2035 terminal). Delegates to the existing shell controls so app.js
 * logic, IDs and view routing stay untouched:
 *   Home    -> #top anchor with data-view (bound by app.js router)
 *   Kundli  -> scrolls to the birth form and focuses the name field
 *   Tools   -> clicks the existing drawer button (tools index inside)
 *   Profile -> clicks the existing Saved pill (profiles modal)
 */
const kundli = document.getElementById("bottomKundli");
const tools = document.getElementById("bottomTools");
const profile = document.getElementById("bottomProfile");

kundli?.addEventListener("click", (e) => {
  e.preventDefault();
  // If another view is active, switch back via the existing router link.
  const calcTab = document.querySelector('#viewNav [data-view="calculator"]');
  if (document.getElementById("top")?.classList.contains("tab-hidden")) calcTab?.click();
  const form = document.getElementById("kundliForm");
  const name = document.getElementById("nameInput");
  form?.scrollIntoView({ behavior: "smooth", block: "start" });
  window.setTimeout(() => name?.focus({ preventScroll: true }), 450);
});
tools?.addEventListener("click", () => document.getElementById("drawerBtn")?.click());
profile?.addEventListener("click", () => document.getElementById("savedPillBtn")?.click());

// Generated/guide pages' bottom nav deep-links Profile to /#profiles:
// open the Saved Profiles modal on arrival (and on later hash change).
function openProfilesFromHash() {
  if (location.hash === "#profiles") document.getElementById("savedPillBtn")?.click();
}
window.addEventListener("hashchange", openProfilesFromHash);
openProfilesFromHash();

// Keep the Home item highlighted only on the calculator view.
const home = document.querySelector('.bottom-nav a[data-view="calculator"]');
function paintActive() {
  if (!home) return;
  const onCalc = !document.getElementById("top")?.classList.contains("tab-hidden");
  home.classList.toggle("active", onCalc);
}
window.addEventListener("hashchange", paintActive);
document.querySelectorAll("[data-view]").forEach((a) =>
  a.addEventListener("click", () => window.setTimeout(paintActive, 0)));
paintActive();

// Phase D axe fix: scrollable regions must be keyboard-focusable
// (scrollable-region-focusable). Results markup is generated after
// calculation, so observe and tag new .table-scroll regions too.
function tagScrollableRegions() {
  document.querySelectorAll(".table-scroll, .rail-rows").forEach((el) => {
    if (!el.hasAttribute("tabindex") &&
        (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)) {
      el.setAttribute("tabindex", "0");
    }
  });
}
tagScrollableRegions();
let scrollTagTimer = 0;
new MutationObserver(() => {
  window.clearTimeout(scrollTagTimer);
  scrollTagTimer = window.setTimeout(tagScrollableRegions, 250);
}).observe(document.body, { childList: true, subtree: true });
window.addEventListener("resize", tagScrollableRegions);
