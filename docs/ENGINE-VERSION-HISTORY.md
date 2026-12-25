# 🕰️ Engine version history

This file separates current runtime facts from historical commit messages.

## Current shipped engine

- Browser engine: **Swiss Ephemeris 3.02.00**
- Ephemeris basis: **JPL DE441**
- JavaScript/WebAssembly package: **swe3wasm 3.2.0**
- Vendored location: site/lib/swe3-3.2.0/
- Upstream source: [aloistr/swe3wasm](https://github.com/aloistr/swe3wasm) and [aloistr/swisseph3](https://github.com/aloistr/swisseph3)

## Previous generation

Earlier revisions used swisseph-wasm 1.1.0 and Swiss Ephemeris 2.10.03 / DE431. Those references in old commit subjects, historical audit files and previous implementation notes describe the code at that point in time. They do not describe the current shipped browser engine.

## History policy

Git commit messages are immutable project history. This repository does not rewrite shared commit history merely to remove accurate descriptions of previous versions. Current documentation, runtime metadata, licence notices and release notes must always identify the active engine version clearly.
