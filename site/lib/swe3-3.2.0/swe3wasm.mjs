// swe3wasm: JavaScript API of Swiss Ephemeris 3 compiled to WebAssembly.
//
//   import initSwe3 from "./swe3wasm.mjs";
//   const swe = await initSwe3();
//   const { xx, retflag } = swe.calc_ut(2451545.0, swe.SE_SUN, swe.SEFLG_SWIEPH | swe.SEFLG_SPEED);
//
// All 107 functions of the SE3 API (swephexp.h) are available under their C
// names without the prefix swe_, with the input arguments in the same order
// as in C. A function with output arguments in C (serr included) returns an
// object with the C return value (retflag for int, retval for double and
// strings) and the outputs under their C names; a function without output
// arguments returns the C return value. Errors are returned as in C and as
// described in the documentation (swephprg3), e.g. retflag ERR with the
// message in serr; nothing is thrown, except TypeError or RangeError for an
// argument that does not fit its C type. signatures.mjs describes every
// function.
// The constants SE_*, SEFLG_*, SEMOD_*, OK, ERR and AS_MAXCH are properties
// of the object returned by initSwe3(), and named exports of constants.mjs.
// The ephemeris 1200 - 2400 is built in (sepl_18, sepl_12): in this range no
// ephemeris files are needed. The fixed stars (sefstars.txt) and the
// fictitious bodies (seorbel.txt) are built into the library (since SE 3.02).
// The default ephemeris path SE_EPHE_PATH is /sweph in the module's file
// system. Other files: see
// ephe_file_names(), load_ephe_files() and mount_ephe_dir() below.
import createSwe3Module from "./wasm/swe3.mjs";
import * as constants from "./constants.mjs";
import { signatures, stateless } from "./signatures.mjs";
export { constants, signatures };

// Every pointer argument gets a region in one buffer per module (JavaScript
// calls into the module one at a time). Each region is followed by GAP bytes;
// with checkBounds they and the allocated but not returned part of output
// arrays are filled with CANARY and checked after the call.
const GAP = 64;
const CANARY = 0xa5;
const INPUT_KINDS = new Set(["double", "int", "bool", "char", "gregflag", "string", "nstring", "inout string", "double[]"]);
const STRING_KINDS = new Set(["string", "nstring", "inout string", "out string", "buf", "serr"]);
const utf8 = new TextEncoder();

// Byte size of the region of a pointer argument, 0 for values
function regionBytes([, kind, size, alloc]) {
  if (kind === "serr")
    return constants.AS_MAXCH;
  if (STRING_KINDS.has(kind))
    return Math.max(alloc || 0, 512);
  if (kind === "double[]" || kind === "out double[]")
    return 8 * Math.max(size, alloc || 0);
  if (kind === "out double" || kind === "out int")
    return 8;
  return 0;
}

// Offsets of the regions of all pointer arguments of a function
function layout(sig) {
  let off = 0;
  const offsets = sig.args.map((a) => {
    const n = regionBytes(a);
    if (n === 0)
      return -1;
    const o = off;
    off += Math.ceil((n + GAP) / 8) * 8;
    return o;
  });
  return { offsets, bytes: off };
}

// Loads and instantiates the WASM module; moduleArg is passed to Emscripten,
// e.g. { locateFile: (f) => "/static/" + f } if swe3.wasm is served elsewhere.
// options.checkBounds: check after every call that the C function wrote
// nothing beyond the returned part of its output arrays (for the tests).
// Returns the API object with the functions and the constants.
export default async function initSwe3(moduleArg = {}, { checkBounds = false } = {}) {
  const m = await createSwe3Module(moduleArg);
  const layouts = {};
  for (const [name, sig] of Object.entries(signatures))
    layouts[name] = layout(sig);
  const buf = m._malloc(Math.max(...Object.values(layouts).map((l) => l.bytes)));
  const argError = (name, an, msg) => new TypeError(`${name}: argument ${an} ${msg}`);
  function writeString(name, an, v, p, n) {
    const bytes = utf8.encode(v);
    if (bytes.length >= n)
      throw new RangeError(`${name}: argument ${an} is longer than ${n - 1} bytes`);
    m.HEAPU8.set(bytes, p);
    m.HEAPU8[p + bytes.length] = 0;
  }
  // C argument of one input value
  function inputValue(name, [an, kind], v) {
    switch (kind) {
      case "double":
        if (typeof v !== "number")
          throw argError(name, an, `must be a number, not ${typeof v}`);
        return v;
      case "int":
        if (!Number.isInteger(v) || v < -2147483648 || v > 2147483647)
          throw argError(name, an, `must be a 32-bit integer, not ${v}`);
        return v;
      case "bool":
        if (typeof v === "boolean")
          return v ? 1 : 0;
        if (v === 0 || v === 1)
          return v;
        throw argError(name, an, `must be true, false, 0 or 1, not ${v}`);
      case "char":
        if (typeof v !== "string" || v.length !== 1 || v.charCodeAt(0) > 127)
          throw argError(name, an, `must be a string of one ASCII character, e.g. "P", not ${JSON.stringify(v)}`);
        return v.charCodeAt(0);
      case "gregflag":
        if (v !== constants.SE_GREG_CAL && v !== constants.SE_JUL_CAL)
          throw new RangeError(`${name}: argument ${an} must be SE_GREG_CAL (1) or SE_JUL_CAL (0), not ${v}`);
        return v;
    }
    throw new Error(`${name}: unknown kind ${kind}`);
  }
  // calls the C function, with ctx (a pointer from swe_ctx_new()) its
  // context version swe_ctx_X(ctx, ...); returns the C return value and the
  // outputs, read from memory before any further call can overwrite them
  function callC(name, inputs, ctx = 0) {
    const sig = signatures[name];
    const { offsets } = layouts[name];
    const ninputs = sig.args.filter((a) => INPUT_KINDS.has(a[1])).length;
    if (inputs.length > ninputs)
      throw new TypeError(`${name}: ${inputs.length} arguments, expected at most ${ninputs}`);
    const cargs = [];
    const checks = [];   // [first byte, end byte, argument name] that must keep CANARY
    let k = 0;
    sig.args.forEach((a, i) => {
      const [an, kind, size, alloc] = a;
      const p = buf + offsets[i];
      const end = p + regionBytes(a);
      if (checkBounds && offsets[i] >= 0) {
        m.HEAPU8.fill(CANARY, p, end + GAP);
        checks.push([end, end + GAP, an]);
      }
      if (INPUT_KINDS.has(kind)) {
        let v = inputs[k++];
        if (v === undefined) {
          if (a.length < 5)
            throw new TypeError(`${name}: argument ${an} is missing`);
          v = a[4];
        }
        if (kind === "string" || kind === "nstring" || kind === "inout string") {
          if (v === null && kind === "nstring") {
            cargs.push(0);
            return;
          }
          if (v !== null && typeof v !== "string")
            throw argError(name, an, `must be a string, not ${typeof v}`);
          writeString(name, an, v ?? "", p, end - p);
          cargs.push(p);
        } else if (kind === "double[]") {
          if (!Array.isArray(v) && !ArrayBuffer.isView(v))
            throw argError(name, an, `must be an array of up to ${size} numbers`);
          if (v.length > size)
            throw argError(name, an, `has ${v.length} elements, at most ${size} are allowed`);
          for (let j = 0; j < size; j++) {
            const x = j < v.length ? v[j] : 0;
            if (typeof x !== "number")
              throw argError(name, an, `[${j}] must be a number`);
            m.HEAPF64[p / 8 + j] = x;
          }
          cargs.push(p);
        } else {
          cargs.push(inputValue(name, a, v));
        }
        return;
      }
      // outputs: the returned part is 0, the rest of an array keeps CANARY
      if (kind === "out double[]") {
        m.HEAPF64.fill(0, p / 8, p / 8 + size);
        if (checkBounds && alloc > size)
          checks.push([p + 8 * size, end, an]);
      } else if (kind === "out double" || kind === "out int") {
        m.HEAPF64[p / 8] = 0;
      } else {
        m.HEAPU8[p] = 0;   // serr, buf, out string
      }
      cargs.push(p);
    });
    const ret = ctx === 0 ? m[`_swe_${name}`](...cargs) : m[`_swe_ctx_${name}`](ctx, ...cargs);
    for (const [from, to, an] of checks) {
      for (let j = from; j < to; j++) {
        if (m.HEAPU8[j] !== CANARY)
          throw new Error(`${name}: the C function wrote beyond the returned part of ${an} (byte ${j - from} of ${to - from})`);
      }
    }
    // outputs, in C order
    const out = {};
    sig.args.forEach((a, i) => {
      const [an, kind, size] = a;
      const p = buf + offsets[i];
      if (kind === "out double[]")
        out[an] = Array.from(m.HEAPF64.subarray(p / 8, p / 8 + size));
      else if (kind === "out double")
        out[an] = m.HEAPF64[p / 8];
      else if (kind === "out int")
        out[an] = m.HEAP32[p / 4];
      else if (kind === "inout string" || kind === "out string" || kind === "serr")
        out[an] = m.UTF8ToString(p);
    });
    let retval = ret;
    if (sig.ret[0] === "string")
      retval = ret === 0 ? null : m.UTF8ToString(ret);
    return { retval, out };
  }
  // the implementation of one entry of the table: (ctx, inputs) -> result;
  // ctx 0 is the state of the instance, else a context
  function impl(name) {
    const sig = signatures[name];
    const [rtype, rname = rtype === "int" ? "retflag" : "retval"] = sig.ret;
    // outputs: the C output arguments and the in/out strings (star names)
    const hasOutputs = sig.args.some((a) => (!INPUT_KINDS.has(a[1]) && a[1] !== "buf") || a[1] === "inout string");
    if (sig.err === "houses")
      return housesImpl(name, rname);
    return (ctx, inputs) => {
      const { retval, out } = callC(name, inputs, ctx);
      if (!hasOutputs)
        return rtype === "void" ? undefined : retval;
      return rtype === "void" ? out : { [rname]: retval, ...out };
    };
  }
  // houses functions: cusps (and cusp_speed) have 37 elements with hsys "G"
  // (Gauquelin sectors), else 13. They return ERR if the house system could
  // not be computed (e.g. Placidus within the polar circle), with the reason
  // in serr: the functions without serr in C (houses, houses_ex,
  // houses_armc) get it from their ex2 variant called with the same
  // arguments, so all of them return serr.
  const HOUSES_EX2 = { houses: "houses_ex2", houses_ex: "houses_ex2", houses_armc: "houses_armc_ex2" };
  function housesImpl(name, rname) {
    const sig = signatures[name];
    const ihsys = sig.args.findIndex((a) => a[0] === "hsys");
    return (ctx, inputs) => {
      const { retval, out } = callC(name, inputs, ctx);
      const hsys = inputs[ihsys] ?? sig.args[ihsys][4];
      const ncusps = hsys === "G" || hsys === "g" ? 37 : 13;
      let serr = out.serr ?? "";
      if (retval === constants.ERR && !("serr" in out)) {
        // houses(tjd_ut, geolat, geolon, hsys) -> houses_ex2(tjd_ut, 0, geolat, geolon, hsys)
        const args2 = name === "houses" ? [inputs[0], 0, inputs[1], inputs[2], hsys] : [...inputs.slice(0, ihsys), hsys];
        serr = callC(HOUSES_EX2[name], args2, ctx).out.serr;
      }
      const res = { [rname]: retval, ...out, serr };
      res.cusps = out.cusps.slice(0, ncusps);
      if (out.cusp_speed)
        res.cusp_speed = out.cusp_speed.slice(0, ncusps);
      return res;
    };
  }
  // Ephemeris files outside 1200 - 2400 and asteroid files (not part of the
  // C library): load_ephe_files() writes them into the module's file system
  // in SE_EPHE_PATH (/sweph), where the library finds them without
  // set_ephe_path(); mount_ephe_dir() makes a directory of the host visible
  // instead (Node.js only). The application provides the files: it downloads
  // them (libswe/README.md) and makes them available, e.g. on its own web
  // server; there is no default source.
  const isNode = typeof process !== "undefined" && process.versions?.node !== undefined;
  const fnbuf = m._malloc(constants.AS_MAXCH);
  // built into the library (libswe/README.md): never needed as files
  const BUILTIN = new Set(["sepl_12.se3", "sepl_18.se3"]);
  // time range of the short asteroid files, 1500 - 2100 (swisseph3.md:217;
  // e.g. se00433s.se1 covers 22 Dec 1499 - 23 Feb 2100)
  const SHORT_START = m._swe_julday(1500, 1, 1, 0, constants.SE_JUL_CAL);
  const SHORT_END = m._swe_julday(2100, 1, 1, 0, constants.SE_GREG_CAL);
  // names of the files the library needs for the Julian days jd_start ...
  // jd_end and the body ipl, as made by swi_gen_filename() (swephlib.c):
  // sepl_NN.se3, seplmNN.se3 (BCE) for the planets, the Moon and the main
  // asteroids, 600 years per file, without the built-in ones. For an
  // asteroid ipl = SE_AST_OFFSET + N also its file astN/seNNNNN.se1
  // (s123456.se1 from 100000 on): the short file seNNNNNs.se1 (1500 - 2100,
  // every numbered asteroid) if jd_start ... jd_end is within 1500 - 2100,
  // else the long file (3000 BCE - 3000 CE, named asteroids only; swephprg3.md:1350-1369);
  // for a planetary moon its file sat/sepmNNNN.se1.
  function ephe_file_names(jd_start, jd_end = jd_start, ipl = constants.SE_SUN) {
    for (const [an, v] of [["jd_start", jd_start], ["jd_end", jd_end]]) {
      if (typeof v !== "number" || !Number.isFinite(v))
        throw new TypeError(`ephe_file_names: argument ${an} must be a finite number`);
    }
    if (!Number.isInteger(ipl))
      throw new TypeError(`ephe_file_names: argument ipl must be an integer, not ${ipl}`);
    const gen = (jd, ipli) => {
      m._swi_gen_filename(jd, ipli, fnbuf);
      return m.UTF8ToString(fnbuf);
    };
    // ipli 0: the planet files (SEI_EMB, sweph.h:137); steps of less than
    // 100 years cannot skip a file of 600 years
    const t0 = Math.min(jd_start, jd_end);
    const t1 = Math.max(jd_start, jd_end);
    const names = new Set();
    for (let jd = t0; jd < t1; jd += 36500)
      names.add(gen(jd, 0));
    names.add(gen(t1, 0));
    const res = [...names].filter((n) => !BUILTIN.has(n));
    if (ipl > constants.SE_AST_OFFSET) {
      const long = gen(t0, ipl);
      res.push(t0 >= SHORT_START && t1 <= SHORT_END ? long.replace(/\.se1$/, "s.se1") : long);
    } else if (ipl > constants.SE_PLMOON_OFFSET) {
      res.push(gen(t0, ipl));
    }
    return res;
  }
  // loads the files names (e.g. from ephe_file_names()) into SE_EPHE_PATH;
  // source: URL base (fetch; browser and Node.js), directory (Node.js) or a
  // function name -> bytes (ArrayBuffer or Uint8Array, or a promise of them).
  // Returns { loaded: [names], failed: [{ name, error }] }; a file that
  // cannot be loaded is reported in failed, nothing is thrown.
  async function load_ephe_files(names, source) {
    if (!Array.isArray(names))
      throw new TypeError("load_ephe_files: argument names must be an array of file names");
    if (typeof source !== "string" && typeof source !== "function")
      throw new TypeError("load_ephe_files: argument source must be a URL, a directory or a function");
    const read = async (name) => {
      if (typeof source === "function")
        return await source(name);
      if (/^(https?|file):/.test(source) || !isNode) {
        const base = new URL(source.endsWith("/") ? source : source + "/", globalThis.location?.href);
        const res = await fetch(new URL(name, base));
        if (!res.ok)
          throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
        return await res.arrayBuffer();
      }
      // only in Node.js: bundlers (webpack, Vite) leave this import as it
      // is, because of the comments and the name in a variable
      const fsModule = "node:fs/promises";
      const { readFile } = await import(/* webpackIgnore: true */ /* @vite-ignore */ fsModule);
      return await readFile(`${source.replace(/\/$/, "")}/${name}`);
    };
    const failed = (await Promise.all(names.map(async (name) => {
      try {
        // a file name, or astN/name, sat/name: nothing outside SE_EPHE_PATH
        if (typeof name !== "string" || !/^([\w-]+\/)?[\w.-]+$/.test(name) || name.includes(".."))
          throw new Error("not the name of an ephemeris file");
        const bytes = await read(name);
        const path = `${constants.SE_EPHE_PATH}/${name}`;
        m.FS.mkdirTree(path.slice(0, path.lastIndexOf("/")));
        m.FS.writeFile(path, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
        return null;
      } catch (e) {
        return { name: String(name), error: e.message };
      }
    }))).filter((f) => f !== null);
    const bad = new Set(failed.map((f) => f.name));
    return { loaded: names.filter((n) => !bad.has(String(n))), failed };
  }
  // Node.js: makes the directory dir of the host visible in the module's
  // file system, without copying, at the same path (or at mountpoint), so
  // that set_ephe_path(dir) works as in C. Returns the path in the module.
  // The mountpoint must not be SE_EPHE_PATH, where load_ephe_files() writes.
  function mount_ephe_dir(dir, mountpoint = dir) {
    if (!isNode)
      throw new Error("mount_ephe_dir: only in Node.js");
    if (typeof dir !== "string" || typeof mountpoint !== "string" || !mountpoint.startsWith("/"))
      throw new TypeError("mount_ephe_dir: dir must be a directory, mountpoint an absolute path like /ephe");
    try {
      m.FS.mkdirTree(mountpoint);
      m.FS.mount(m.NODEFS, { root: dir }, mountpoint);
    } catch (e) {
      throw new Error(`mount_ephe_dir: cannot mount ${dir} at ${mountpoint} (errno ${e.errno ?? e.message})`);
    }
    return mountpoint;
  }
  // a function with its name, calling f(ctx, inputs)
  const named = (name, f) => Object.defineProperty(f, "name", { value: name });
  const api = { ...constants };
  const impls = {};
  for (const name of Object.keys(signatures)) {
    impls[name] = impl(name);
    api[name] = named(name, (...inputs) => impls[name](0, inputs));
  }
  // Contexts (SE 3.01 context API, swephprg3 chapter 20): new Context() is
  // an independent state of the library (settings, open files, saved
  // results), as in the Node.js package swisseph3 (nse3). Every function
  // that uses the state is a method with the same arguments and results; it
  // calls swe_ctx_X(ctx, ...). The functions without state (stateless in
  // signatures.mjs) are no methods. close() closes the files of the context
  // and frees its memory as swe_close(); the context remains usable.
  // free() ends the context (swe_ctx_free()); a program that makes many
  // contexts should call it, because the garbage collector does not see
  // the memory of the module (measured: the heap grew by 10 MB per 200
  // contexts until a collection). A Context that is no longer referenced
  // is also freed by the garbage collector (FinalizationRegistry).
  const pointers = new WeakMap();
  const freeCtx = new FinalizationRegistry((p) => m._swe_ctx_free(p));
  const ctxOf = (obj, name) => {
    const p = pointers.get(obj);
    if (p === undefined)
      throw new TypeError(`Context.${name}: called on an object that is not a Context, or after free()`);
    return p;
  };
  class Context {
    constructor() {
      const p = m._swe_ctx_new();
      if (p === 0)
        throw new Error("Context: swe_ctx_new(): not enough memory");
      pointers.set(this, p);
      freeCtx.register(this, p, this);
    }
    // ends the context: closes its files and frees its memory; further
    // calls throw TypeError
    free() {
      const p = ctxOf(this, "free");
      pointers.delete(this);
      freeCtx.unregister(this);
      m._swe_ctx_free(p);
    }
  }
  for (const name of Object.keys(signatures).filter((n) => !stateless.includes(n))) {
    Object.defineProperty(Context.prototype, name, {
      value: named(name, function (...inputs) {
        return impls[name](ctxOf(this, name), inputs);
      }),
      writable: true,
      configurable: true,
    });
  }
  return Object.assign(api, { Context, ephe_file_names, load_ephe_files, mount_ephe_dir });
}
