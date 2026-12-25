# 🧪 Quality assurance

This directory contains reproducible calculation fixtures and regression checks.

## Key files

- golden-chart.json — frozen reference chart values.
- check_golden_chart.py — command-line golden-chart comparison.
- RESULTS.md — recorded verification results.

## Test policy

- Keep expected values and provenance beside each fixture.
- Do not replace a failing expected value just to make a test pass.
- Add edge cases for timezone history, daylight-saving transitions, boundary times and ephemeris limits.
- Never use identifiable birth data without explicit permission.
- Run the GitHub Actions workflows before proposing a merge. The browser suite and API suite are separate gates.

Manual browser smoke-test material is stored in manual/.