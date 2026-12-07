/**
 * ephemeris.worker.js — the KundliVed ephemeris Web Worker (Batch 1).
 *
 * All Swiss Ephemeris (swisseph-wasm) computation runs here, off the
 * main thread, so mobile scrolling and the ±30 min sensitivity slider
 * stay smooth while heavy scans (lifetime eclipse hits, Sade Sati
 * timelines, dasha packs) compute. The worker hosts the exact same
 * job implementations the in-page fallback uses (ephemeris-jobs.js) —
 * one code path, two threads.
 *
 * Protocol (owner's pattern): the client posts { id, type, payload };
 * the worker answers { id, ok: true, result } or
 * { id, ok: false, error }. A { type: "READY", ok } message is posted
 * once the WASM engine is initialised (or with ok: false if it cannot
 * load, so the client can fall back without waiting for a timeout).
 * No birth data leaves the device: this worker is same-origin static
 * code and makes no network requests of its own beyond the engine
 * files the page already loads.
 */
import { createKundliEngine } from "./kundli.js";
import { createJobRunner } from "./ephemeris-jobs.js";

let runnerPromise = null;
function getRunner() {
  runnerPromise ??= (async () => createJobRunner(await createKundliEngine()))();
  return runnerPromise;
}

// Warm the engine immediately; READY fires only after init succeeds,
// so the client's first job never races the WASM load.
getRunner().then(
  () => self.postMessage({ type: "READY", ok: true }),
  (err) => self.postMessage({ type: "READY", ok: false, error: String((err && err.message) || err) })
);

self.onmessage = async (event) => {
  const { id, type, payload } = event.data || {};
  if (id === undefined || !type) return;
  try {
    const run = await getRunner();
    const result = await run(type, payload);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
