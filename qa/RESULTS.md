# Golden-Chart QA — Results

**Run date:** 2026-12-24 (re-run under PyJHora 5.0.8.5; first run 2026-12-06 under 5.0.6, same 21/21)
**Script:** `check_golden_chart.py` (run with the pinned PyJHora venv:
`/tmp/pyjhora508-venv/bin/python check_golden_chart.py`)
**Reference engine:** PyJHora 5.0.8.5 / Swiss Ephemeris (pyswisseph 2.10.3.2), Lahiri ayanamsa
**Golden values:** `golden-chart.json` (from `computed-values.md` + `benchmark-results.md`, 2026-12-06)

## Result: 21 / 21 checks PASS (exit code 0)

| Group | Checks | Result |
|---|---|---|
| D1 positions (Lagna + 9 grahas, sign + degree, tol 0.01°) | 10 | PASS — worst diff 0.0010° (nodes, rounding of the 3-dp golden values) |
| Ashtakavarga SAV row + total | 2 | PASS — row exact, total 337 |
| Shadbala total rupas (7 grahas, tol 0.01) | 7 | PASS — all exact to 2 dp |
| Vimshottari Jupiter–Venus antardasha dates | 2 | PASS — start 2025-10-14, end 2028-06-12, exact |

## Notes

- Rahu/Ketu are asserted on the **mean node** (site default). PyJHora's
  chart API returns the true node, so the script takes the nodes from
  pyswisseph `MEAN_NODE` minus the Lahiri ayanamsa — the 2026-12-06
  benchmark verified this equals PyJHora's mean node (abs 170.714°).
  Computed here: Rahu Virgo 20.7150°, Ketu Pisces 20.7150° (golden
  20.714°, diff 0.001° — within tolerance).
- The golden Moon (Virgo 29.995°) sits ~0.005° inside Virgo; this chart
  must always carry the sign-boundary flag (see `golden-chart.json`).
- This pack is the Phase 0 gate test. Re-run it after EVERY engine,
  code or data change; any number moving stops the change.
