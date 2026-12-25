<div align="center">

<img src="docs/assets/kundlived-banner.svg" alt="KundliVed — Vedic astrology, made transparent" width="100%">

# 🪷 KundliVed

### Vedic astrology, made transparent.

**A free, open-source Vedic birth-chart and Panchang platform — calculated on your device.**

[![CI](https://github.com/SUFISIR/kundlived/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/SUFISIR/kundlived/actions/workflows/verify.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Hosted on Cloudflare Pages](https://img.shields.io/badge/Hosted%20on-Cloudflare%20Pages-orange.svg)](https://pages.cloudflare.com/)
[![Swiss Ephemeris](https://img.shields.io/badge/Astronomy-Swiss%20Ephemeris%203.02.00-7257c7.svg)](https://www.astro.com/swisseph/)

[🌐 Open the live app](https://kundlived.pages.dev/) · [📚 Documentation](docs/README.md) · [🧪 QA guide](qa/README.md) · [🐛 Report a bug](https://github.com/SUFISIR/kundlived/issues/new/choose)

</div>

---

## 🌟 What is KundliVed?

KundliVed creates Vedic birth charts and Panchang information with an emphasis on **visible calculation conventions, reproducible checks and user privacy**. Its primary chart calculations run locally in the browser through WebAssembly. You do not need an account.

## ✨ What you can explore

| 🧭 Area | 🔎 Highlights |
|---|---|
| 🪐 Birth charts | D1, D9 and divisional charts, planetary positions and chart details |
| 🕰️ Timing | Vimshottari dasha, transits, Panchang and daily timings |
| 📜 Traditions | KP, Lal Kitab, Jaimini and selected classical calculations |
| 🔬 Verification | Golden-chart fixtures, benchmark notes and an optional cloud comparison |
| 🌏 Learning | Guides, corrections, public Panchang data and embeddable widgets |
| 📱 Access | Responsive web app and installable PWA support |

## 🔐 Privacy by design

- **Local-first:** the main chart is calculated on the visitor's device.
- **No account:** visitors can use the app without signing up.
- **Optional cloud comparison:** off by default. If a visitor enables it, birth date, time and coordinates are sent to the verification API for that comparison.
- **Analytics choice:** Google Analytics loads only after explicit opt-in. Cloudflare Web Analytics is separate and cookieless.
- **No death or longevity predictions:** explicitly excluded from the product.

Read the [privacy information](https://kundlived.pages.dev/privacy/) and the [project's technical notes](docs/).

## 🧰 Technology

| Layer | Stack |
|---|---|
| Frontend | HTML, CSS and JavaScript modules |
| Browser astronomy | Swiss Ephemeris **3.02.00**, JPL DE441 basis, via swe3wasm 3.2.0 |
| Verification API | Python, FastAPI and Render |
| Hosting | Cloudflare Pages |
| Quality automation | GitHub Actions, Node.js, Python and browser E2E checks |

> **Version note:** older Git history may mention Swiss Ephemeris 2.10.03 / DE431 or swisseph-wasm 1.1.0. Those are historical engine generations. The current browser engine is Swiss Ephemeris 3.02.00 / DE441 via swe3wasm 3.2.0. See [engine version history](docs/ENGINE-VERSION-HISTORY.md).

## 🚀 Run it locally

You need Python 3. The static site does not need a frontend build step.

```bash
git clone https://github.com/SUFISIR/kundlived.git
cd kundlived
python3 -m http.server 8931 --directory site
```

Open **http://127.0.0.1:8931** in your browser.

For the optional API, see [DEPLOY.md](DEPLOY.md) and the [API directory](api/).

## 🧪 Quality and checks

The repository's GitHub Actions workflows are the canonical automated checks. They cover frontend and engine regression suites, independent astronomy comparisons, browser end-to-end checks and API verification.

- [⚙️ CI workflows](.github/workflows/)
- [🧪 QA documentation](qa/README.md)
- [📐 Accuracy and benchmark notes](https://kundlived.pages.dev/guides/accuracy)
- [🛠️ Corrections log](https://kundlived.pages.dev/guides/corrections)

## 🗺️ Repository map

| Path | Contents |
|---|---|
| `site/` | Production website, browser engine and static content |
| `api/` | Optional FastAPI verification service |
| `docs/` | Architecture, licensing, project notes and audit history |
| `qa/` | Golden charts, regression fixtures and manual QA |
| `engine-test/` | Engine experiments and reference checks |
| `tools/` | Data generation and maintenance utilities |
| `.github/` | CI workflows and contribution templates |

## 📖 Project guide

- 🧭 [Documentation index](docs/README.md)
- 🚢 [Deployment guide](DEPLOY.md)
- ⚖️ [Licence notes](docs/LICENCE-NOTES.md)
- 🕰️ [Engine version history](docs/ENGINE-VERSION-HISTORY.md)
- 🧪 [QA guide](qa/README.md)
- 🧩 [Feature history](FEATURES-ADDED.md)
- 📊 [Project report](FINAL-REPORT.md)
- 🔎 [SEO audit](SEO-AUDIT.md)

## 🤝 Contributing

Contributions are welcome — especially reproducible bug reports, accessibility improvements, documentation fixes and test coverage.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md).
2. Check existing [issues](https://github.com/SUFISIR/kundlived/issues).
3. Open an issue before large or architecture-changing work.
4. Include steps to reproduce and tests for code changes.

Please never publish another person's birth details in issues, screenshots or test fixtures without their explicit permission.

## ⚖️ Licence

KundliVed's own code is licensed under **GNU AGPL-3.0**. The bundled Swiss Ephemeris engine is distributed under **AGPL-3.0-or-later** (or Astrodienst's separate Professional Licence). Review [LICENSE](LICENSE), [licence notes](docs/LICENCE-NOTES.md) and the upstream notices shipped beside the engine. The software is provided without warranty.

---

<div align="center">

**🪷 Built for clarity. Open to inspection. Respectful of privacy.**

[🌐 kundlived.pages.dev](https://kundlived.pages.dev/) · [⭐ Star the repository](https://github.com/SUFISIR/kundlived)

</div>
