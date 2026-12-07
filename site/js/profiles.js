/**
 * profiles.js — on-device birth-profile library (Gemini-review fix 1).
 *
 * Multiple named birth profiles, stored ONLY in this browser's
 * localStorage. This module is pure storage logic: it takes a
 * Storage-like object (getItem/setItem/removeItem) and never touches
 * the network, the DOM, or any other API — saving, switching, renaming
 * and deleting a profile cannot send birth data anywhere, because
 * there is no code path here that could. The privacy claim is also
 * locked by tests/verify-profiles.mjs, which scans this file for any
 * network API.
 *
 * Profile shape (all strings except lat/lon/tz numbers):
 *   { id, name, date, time, place, lat, lon, tz, iana, ayanamsa, node }
 * `tz` is the fixed offset (minutes) selected for the profile; `iana`
 * is the IANA zone name when the place came from the gazetteer or the
 * geocoder (the offset is then re-derived for the birth date, exactly
 * like the main form does).
 */
export const PROFILES_KEY = "kv-profiles";
export const ACTIVE_KEY = "kv-active-profile";

function safeParse(raw) {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((p) => p && typeof p.id === "string") : [];
  } catch { return []; }
}

export function loadProfiles(storage) {
  try { return safeParse(storage.getItem(PROFILES_KEY)); } catch { return []; }
}

export function saveProfiles(storage, list) {
  try { storage.setItem(PROFILES_KEY, JSON.stringify(list)); } catch { /* private mode / quota: library is best-effort */ }
}

export function getActiveId(storage) {
  try { return storage.getItem(ACTIVE_KEY) || null; } catch { return null; }
}

export function setActiveId(storage, id) {
  try {
    if (id) storage.setItem(ACTIVE_KEY, id);
    else storage.removeItem(ACTIVE_KEY);
  } catch { /* best-effort */ }
}

let counter = 0;
export function newProfileId() {
  counter += 1;
  return `p${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** Insert or replace a profile (matched by id); returns the stored list. */
export function upsertProfile(storage, profile) {
  const list = loadProfiles(storage);
  const i = list.findIndex((p) => p.id === profile.id);
  if (i >= 0) list[i] = profile; else list.push(profile);
  saveProfiles(storage, list);
  return list;
}

/** Remove a profile; clears the active id if it pointed at it. */
export function deleteProfile(storage, id) {
  const list = loadProfiles(storage).filter((p) => p.id !== id);
  saveProfiles(storage, list);
  if (getActiveId(storage) === id) setActiveId(storage, null);
  return list;
}

/** Rename a profile in place; returns the updated profile or null. */
export function renameProfile(storage, id, name) {
  const list = loadProfiles(storage);
  const p = list.find((x) => x.id === id);
  if (!p) return null;
  p.name = String(name || "").trim() || p.name;
  saveProfiles(storage, list);
  return p;
}

export function getProfile(storage, id) {
  return loadProfiles(storage).find((p) => p.id === id) || null;
}

export function getActiveProfile(storage) {
  const id = getActiveId(storage);
  return id ? getProfile(storage, id) : null;
}
