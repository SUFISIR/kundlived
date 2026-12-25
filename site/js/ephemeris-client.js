/**
 * ephemeris-client.js — promise-based client for the ephemeris Web
 * Worker (Batch 1). app.js calls `ephem.call(type, payload)` and gets
 * back a Promise for the job result; it never talks to the worker (or
 * the WASM engine) directly.
 *
 * Fallback (hard requirement): if Workers are unavailable, blocked, or
 * the worker fails to initialise, the SAME job implementations run
 * in-page on the main thread (ephemeris-jobs.js + a lazily created
 * engine) — identical results, no error shown to the visitor (a
 * console note only). `ephem.mode` reports "worker" | "local" |
 * "starting" and is mirrored to window.kundliEphem for the e2e suite.
 */

const READY_TIMEOUT_MS = 20000;
const CALL_TIMEOUT_MS = 180000;

let mode = "starting";
let seq = 0;
const pending = new Map();
let worker = null;
let workerReady = null; // Promise<boolean>
let localRunnerPromise = null;

async function localRunner() {
  localRunnerPromise ??= (async () => {
    const [{ createKundliEngine }, { createJobRunner }] = await Promise.all([
      import("./kundli.js"),
      import("./ephemeris-jobs.js"),
    ]);
    return createJobRunner(await createKundliEngine());
  })();
  return localRunnerPromise;
}

async function callLocal(type, payload) {
  const run = await localRunner();
  return run(type, payload);
}

function failAllPending(err) {
  for (const [, p] of pending) { clearTimeout(p.timer); p.reject(err); }
  pending.clear();
}

function startWorker() {
  if (typeof Worker === "undefined") return Promise.resolve(false);
  try {
    worker = new Worker(new URL("./ephemeris.worker.js", import.meta.url), { type: "module" });
  } catch {
    worker = null;
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => { cleanup(); resolve(false); }, READY_TIMEOUT_MS);
    const cleanup = () => {
      clearTimeout(timer);
      worker.removeEventListener("message", onMsg);
      worker.removeEventListener("error", onErr);
    };
    const onMsg = (e) => {
      if (e.data && e.data.type === "READY") { cleanup(); resolve(!!e.data.ok); }
    };
    const onErr = () => { cleanup(); resolve(false); };
    worker.addEventListener("message", onMsg);
    worker.addEventListener("error", onErr);
  });
}

function wireWorkerMessages() {
  worker.addEventListener("message", (e) => {
    const { id, ok, result, error } = e.data || {};
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    clearTimeout(p.timer);
    if (ok) p.resolve(result);
    else p.reject(new Error(error || "Ephemeris worker job failed"));
  });
  worker.addEventListener("error", () => {
    // The worker died mid-flight: fall back to in-page compute for
    // everything from here on; in-flight calls reject and their
    // callers may retry (the app's entry points simply re-run).
    if (mode === "worker") {
      mode = "local";
      console.info("[kundlived] ephemeris worker error — continuing with in-page compute (identical results).");
    }
    failAllPending(new Error("Ephemeris worker failed"));
  });
}

/* Lazy start (SEO foundation / CWV): the worker — and with it the
 * ~5.5 MB Swiss Ephemeris 3 download (~4.6 MB compressed) — does NOT start at module import.
 * It starts on the first ephem.call(), or when app.js calls
 * startEphem() after first paint / on first interaction. `ready`
 * keeps its promise shape: it resolves once the (deferred) boot has
 * completed, whenever that happens. Behaviour after boot is
 * byte-for-byte what it was when the boot was eager. */
let resolveReady;
const ready = new Promise((res) => { resolveReady = res; });
let bootPromise = null;
export function startEphem() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    const ok = await startWorker();
    if (ok && worker) {
      mode = "worker";
      wireWorkerMessages();
    } else {
      mode = "local";
      if (worker) { try { worker.terminate(); } catch { /* already gone */ } worker = null; }
      console.info("[kundlived] Web Worker unavailable — computing in-page (identical results).");
      // Warm the local engine so the first job is not the slow one.
      localRunner().catch(() => { /* surfaced on the first real call */ });
    }
    resolveReady(mode);
    return mode;
  })();
  return bootPromise;
}

function callViaWorker(type, payload) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Ephemeris job ${type} timed out`));
    }, CALL_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    try {
      worker.postMessage({ id, type, payload });
    } catch (err) {
      clearTimeout(timer);
      pending.delete(id);
      reject(err);
    }
  });
}

export const ephem = {
  get mode() { return mode; },
  ready,
  start: startEphem,
  async call(type, payload) {
    startEphem();
    await ready;
    if (mode === "worker") {
      try {
        return await callViaWorker(type, payload);
      } catch (err) {
        // One transparent retry in-page before surfacing anything —
        // the jobs are pure, so a retry is safe and identical.
        mode = "local";
        console.info(`[kundlived] worker job ${type} failed (${err.message}) — retrying in-page.`);
        return callLocal(type, payload);
      }
    }
    return callLocal(type, payload);
  },
};

if (typeof window !== "undefined") window.kundliEphem = ephem;
