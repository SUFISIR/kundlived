# Three.js 0.188.0 (vendored, unmodified)

Decorative hero 3D (`site/js/celestial.js`, lazy-loaded) and the results
dashboard 3D zodiac ring (`site/js/chart-3d.js`, lazy-loaded on the 2D/3D
toggle). No calculation comes from this library: dashboard marker angles
are the engine's own sidereal longitudes, passed read-only from app.js.

- **Version:** 0.188.0 (npm package `three@0.188.0`)
- **Source:** `npm pack three@0.188.0` tarball, files copied byte-for-byte
  from `package/build/` and `package/LICENSE`. No edits, no minification.
- **Licence:** MIT — see `LICENSE` in this directory.
- **Loading:** `three.module.js` imports `./three.core.js` (relative), so
  both files must stay side by side. Import map in `site/index.html` maps
  the bare specifier `three` to `/lib/three-0.188.0/three.module.js`.
- **Service worker:** runtime cache-first for `/lib/three-0.188.0/*`,
  deliberately NOT precached (only hero visitors pay the download).

## Files (SHA-256 of the committed bytes)

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `three.module.js` | 675,006 | `39285d39d35cc2200d6f702a4ecdd72289ee905fdc47efee823b3b254221e25d` |
| `three.core.js` | 1,500,994 | `d1b39908842386771ba74ea324af1e0e9778f9c3667a95fb2e4bef07038519a7` |
| `LICENSE` | 1,081 | `8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc` |

Gzip sizes (local `gzip -c`): `three.module.js` 134,644 B,
`three.core.js` 298,249 B.

## Upgrading

Vendor the new release into a new `lib/three-<version>/` directory,
update the import map + this README + hashes, bump the service-worker
cache name, and delete the old directory in the same commit.
