#!/usr/bin/env python3
"""
repack_data.py — the KundliVed WASM diet for the swisseph-wasm data
package (Phase E).

The shipped Emscripten package (site/lib/swisseph-1.1.0/wasm/swisseph.data)
bundles six files. One of them — seas_18.se1, the asteroid ephemeris
(223,002 bytes) — is never read: no code path in the site computes an
asteroid body (no SE_AST_OFFSET / asteroid number is ever passed to
swe_calc), and the full verification battery proves it (the diet is
only kept if every suite, the 103-chart benchmark and the oracle
ladder pass unchanged against the repacked bundle).

This script rebuilds swisseph.data without the dropped files and
rewrites the loadPackage({...}) metadata in swisseph.js to match.
The pristine package is preserved in tools/swisseph-package-orig/;
run this script from there to restore or re-derive.

Usage: python3 repack_data.py [--drop seas_18.se1 ...]
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE_WASM = HERE.parent.parent / "site" / "lib" / "swisseph-1.1.0" / "wasm"
DROP = {"seas_18.se1"}
if "--drop" in sys.argv:
    DROP = set(sys.argv[sys.argv.index("--drop") + 1:])


def main():
    js_path = SITE_WASM / "swisseph.js"
    data_path = SITE_WASM / "swisseph.data"
    src = js_path.read_text(encoding="utf-8")
    data = data_path.read_bytes()

    m = re.search(r"loadPackage\(\{files:\[(.*?)\],remote_package_size:(\d+)\}\)", src)
    if not m:
        raise SystemExit("loadPackage metadata not found — package format changed, aborting")
    files = re.findall(r'\{filename:"([^"]+)",start:(\d+),end:(\d+)\}', m.group(1))
    if not files:
        raise SystemExit("no files parsed from loadPackage metadata")

    kept, dropped, out, pos = [], [], bytearray(), 0
    for filename, start, end in files:
        start, end = int(start), int(end)
        base = filename.rsplit("/", 1)[-1]
        if base in DROP:
            dropped.append((base, end - start))
            continue
        chunk = data[start:end]
        kept.append((filename, pos, pos + len(chunk)))
        out += chunk
        pos += len(chunk)

    if not dropped:
        raise SystemExit(f"nothing dropped (DROP={DROP}) — already dieted?")
    meta = "loadPackage({files:[" + ",".join(
        f'{{filename:"{fn}",start:{s},end:{e}}}' for fn, s, e in kept
    ) + f"],remote_package_size:{len(out)}}})"
    src = src[:m.start()] + meta + src[m.end():]

    data_path.write_bytes(bytes(out))
    js_path.write_text(src, encoding="utf-8")
    saved = sum(n for _b, n in dropped)
    print(f"dropped: {dropped}")
    print(f"kept: {[k[0] for k in kept]}")
    print(f"swisseph.data: {len(data)} -> {len(out)} bytes (saved {saved})")


if __name__ == "__main__":
    main()
