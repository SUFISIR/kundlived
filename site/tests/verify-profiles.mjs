#!/usr/bin/env node
/**
 * verify-profiles.mjs — on-device profile library (Gemini-review fix 1).
 *
 * Proves, against js/profiles.js with an in-memory Storage shim:
 *  - save / upsert / switch (active id) / rename / delete round-trips
 *  - persistence: a fresh read from the same storage sees the library
 *  - deleting the active profile clears the active pointer
 *  - corrupt storage degrades to an empty library, never a throw
 *  - PRIVACY: profiles.js contains no network API at all (fetch, XHR,
 *    sendBeacon, WebSocket) — profile operations cannot send birth
 *    data anywhere because there is no code path that could.
 * Also locks the app wiring in index.html/app.js (library UI present,
 * restore-on-load present, matching profile pickers present).
 */
import { readFileSync } from "node:fs";
import {
  PROFILES_KEY, ACTIVE_KEY, loadProfiles, saveProfiles, getActiveId, setActiveId,
  newProfileId, upsertProfile, deleteProfile, renameProfile, getProfile, getActiveProfile,
} from "../js/profiles.js";

let pass = 0, fail = 0;
const bad = [];
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; bad.push(`${name} ${extra}`); } };

function shim() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m,
  };
}

const A = { id: "a1", name: "Aarav", date: "1996-05-29", time: "16:59", place: "Hisar, Haryana", lat: 29.1492, lon: 75.7217, tz: 330, iana: "Asia/Kolkata", ayanamsa: "lahiri", node: "mean" };
const B = { id: "b2", name: "Meera", date: "2001-11-03", time: "07:15", place: "Jaipur, Rajasthan", lat: 26.9124, lon: 75.7873, tz: 330, iana: "Asia/Kolkata", ayanamsa: "lahiri", node: "mean" };

// --- save + persistence ---
{
  const s = shim();
  ok("library starts empty", loadProfiles(s).length === 0);
  upsertProfile(s, A);
  upsertProfile(s, B);
  ok("two profiles saved", loadProfiles(s).length === 2);
  ok("stored under the documented key as JSON", typeof s.getItem(PROFILES_KEY) === "string" && JSON.parse(s.getItem(PROFILES_KEY)).length === 2);
  const again = loadProfiles(s); // a "new visit" re-reads the same storage
  ok("persistence: re-read sees both profiles with data intact",
    again.find((p) => p.id === "a1")?.place === "Hisar, Haryana" && again.find((p) => p.id === "b2")?.time === "07:15");
}

// --- upsert replaces, never duplicates ---
{
  const s = shim();
  upsertProfile(s, A);
  upsertProfile(s, { ...A, time: "17:02" });
  ok("upsert by id replaces in place", loadProfiles(s).length === 1 && getProfile(s, "a1").time === "17:02");
}

// --- switch (active pointer) ---
{
  const s = shim();
  upsertProfile(s, A); upsertProfile(s, B);
  setActiveId(s, "b2");
  ok("active id stored under its key", s.getItem(ACTIVE_KEY) === "b2");
  ok("getActiveProfile follows the pointer", getActiveProfile(s)?.name === "Meera");
  setActiveId(s, "a1");
  ok("switching moves the pointer", getActiveProfile(s)?.name === "Aarav");
  setActiveId(s, null);
  ok("clearing the pointer leaves no active profile", getActiveProfile(s) === null && getActiveId(s) === null);
}

// --- rename ---
{
  const s = shim();
  upsertProfile(s, A);
  const r = renameProfile(s, "a1", "Aarav Sharma");
  ok("rename updates the stored name", r?.name === "Aarav Sharma" && getProfile(s, "a1").name === "Aarav Sharma");
  ok("rename of a missing id returns null", renameProfile(s, "nope", "X") === null);
  ok("blank rename keeps the old name", renameProfile(s, "a1", "   ")?.name === "Aarav Sharma");
}

// --- delete ---
{
  const s = shim();
  upsertProfile(s, A); upsertProfile(s, B);
  setActiveId(s, "a1");
  deleteProfile(s, "a1");
  ok("delete removes the profile", loadProfiles(s).length === 1 && getProfile(s, "a1") === null);
  ok("deleting the active profile clears the pointer", getActiveId(s) === null);
  deleteProfile(s, "b2");
  ok("deleting the last profile empties the library", loadProfiles(s).length === 0);
}

// --- corrupt / hostile storage degrades safely ---
{
  const s = shim();
  s.setItem(PROFILES_KEY, "{not json");
  ok("corrupt JSON reads as an empty library", loadProfiles(s).length === 0);
  s.setItem(PROFILES_KEY, JSON.stringify([{ name: "no id" }, null, 42]));
  ok("entries without a string id are dropped", loadProfiles(s).length === 0);
  const throwing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }, removeItem() { throw new Error("denied"); } };
  ok("throwing storage never throws out of the module",
    (() => { try { loadProfiles(throwing); saveProfiles(throwing, []); setActiveId(throwing, "x"); return getActiveId(throwing) === null; } catch { return false; } })());
}

// --- ids are unique ---
{
  const ids = new Set(Array.from({ length: 200 }, () => newProfileId()));
  ok("newProfileId is unique across 200 draws", ids.size === 200);
}

// --- PRIVACY: the module has no network surface at all ---
{
  const src = readFileSync(new URL("../js/profiles.js", import.meta.url), "utf8");
  ok("privacy: profiles.js uses no fetch", !/\bfetch\s*\(/.test(src));
  ok("privacy: profiles.js uses no XMLHttpRequest", !/XMLHttpRequest/.test(src));
  ok("privacy: profiles.js uses no sendBeacon", !/sendBeacon/.test(src));
  ok("privacy: profiles.js uses no WebSocket", !/WebSocket/.test(src));
  ok("privacy: profiles.js touches no DOM", !/document\.|window\./.test(src));
}

// --- app wiring locks (index.html + app.js) ---
{
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  ok("wiring: library UI present (select, name field, 4 actions, status)",
    ["profileLibSelect", "profileNameInput", "profileSaveBtn", "profileLoadBtn", "profileRenameBtn", "profileDeleteBtn", "profileStatus"]
      .every((id) => html.includes(`id="${id}"`)));
  ok("wiring: header pill carries the profile switcher select", html.includes('id="profileSwitch"'));
  ok("wiring: matching partners can pick a saved profile", html.includes('id="g-profilePick"') && html.includes('id="b-profilePick"'));
  ok("wiring: privacy note sits with the library controls", html.includes('data-i18n="profNote"'));
  ok("wiring: app.js imports the profiles module", app.includes('from "./profiles.js"'));
  ok("wiring: app.js restores the active profile on load", app.includes("restoreActiveProfile"));
  ok("wiring: app.js upserts on successful generation", app.includes("rememberActiveProfile"));
}

console.log(`verify-profiles: ${pass} passed, ${fail} failed`);
if (bad.length) { console.log(bad.map((b) => "FAIL " + b).join("\n")); process.exit(1); }
