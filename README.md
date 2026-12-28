<div align="center">

<img src="docs/assets/kundlived-banner.svg" alt="KundliVed — Vedic astrology, made transparent" width="100%">

# 🪷 KundliVed

**Open, auditable Vedic astrology — calculated in your browser.**

Clear calculation conventions · Local-first privacy · Reproducible checks

[![CI](https://github.com/SUFISIR/kundlived/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/SUFISIR/kundlived/actions/workflows/verify.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Cloudflare Pages](https://img.shields.io/badge/Hosted%20on-Cloudflare%20Pages-orange.svg)](https://pages.cloudflare.com/)
[![Swiss Ephemeris](https://img.shields.io/badge/Engine-Swiss%20Ephemeris%203.02.00-7257c7.svg)](https://www.astro.com/swisseph/)

[🌐 Live app](https://kundlived.pages.dev/) · [📚 Documentation](docs/README.md) · [🧪 QA](qa/README.md) · [🐛 Issues](https://github.com/SUFISIR/kundlived/issues)

</div>

---

## ✨ About

KundliVed is a free Vedic birth-chart and Panchang platform. Its main chart calculations run locally in your browser using WebAssembly. No account is required.

The project makes its calculation settings, conventions, verification material and corrections available for inspection.

## 🪐 What it includes

| | Feature | Details |
|---|---|---|
| 🪷 | Birth charts | D1, D9 and divisional charts, planetary positions and chart details |
| 🕰️ | Timing | Vimshottari dasha, transits, Panchang and daily timings |
| 📜 | Traditions | KP, Lal Kitab, Jaimini and selected classical methods |
| 🔬 | Verification | Golden-chart fixtures, regression suites and optional cloud comparison |
| 🌏 | Learning | Guides, corrections, public Panchang data and embeddable widgets |
| 📱 | Access | Responsive website and installable PWA support |

## 🔐 Privacy

- **Local-first calculations:** the main chart is computed on the visitor's device.
- **No account required:** visitors can use the app without signing up.
- **Optional cloud comparison:** off by default. When enabled, birth date, time and coordinates are sent to the verification API for that comparison.
- **Analytics consent:** Google Analytics loads only after explicit opt-in. Cloudflare Web Analytics is separate and cookieless.

See the [privacy page](https://kundlived.pages.dev/privacy/) for the visitor-facing explanation.

## 🧰 Technology

| Component | Technology |
|---|---|
| Website | HTML, CSS and JavaScript modules |
| Browser astronomy | Swiss Ephemeris 3.02.00 / JPL DE441 via swe3wasm 3.2.0 |
| Optional verification API | Python and FastAPI |
| Hosting | Cloudflare Pages |
| Automated checks | GitHub Actions, Node.js, Python and browser E2E |

Older engine versions mentioned in Git history are historical records, not the current browser engine. See [engine version history](docs/ENGINE-VERSION-HISTORY.md).

## 🚀 Run locally

Requirements: Python 3.

```bash
git clone https://github.com/SUFISIR/kundlived.git
cd kundlived
python3 -m http.server 8931 --directory site
```

Open http://127.0.0.1:8931.

For the optional API and deployment configuration, see the [deployment guide](DEPLOY.md).

## 🧪 Quality

The repository includes automated checks for application behaviour, astronomy calculations, browser workflows and the optional API.

- [CI workflows](.github/workflows/)
- [QA guide and fixtures](qa/README.md)
- [Accuracy and benchmark notes](https://kundlived.pages.dev/guides/accuracy)
- [Corrections log](https://kundlived.pages.dev/guides/corrections)

## 🗂️ Repository structure

| Directory | Purpose |
|---|---|
| `site/` | Production website, browser engine and static content |
| `api/` | Optional verification API |
| `qa/` | Regression fixtures and QA tools |
| `engine-test/` | Astronomy engine experiments and reference checks |
| `tools/` | Data generation and maintenance utilities |
| `docs/` | Architecture, licensing, guides and historical records |
| `.github/` | CI workflows and contribution templates |

## 📖 Project documentation

- [Documentation index](docs/README.md)
- [Architecture and site overview](site/README.md)
- [Deployment guide](DEPLOY.md)
- [Licensing notes](docs/LICENCE-NOTES.md)
- [Engine version history](docs/ENGINE-VERSION-HISTORY.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

Historical audits, reports and superseded planning drafts are retained in [docs/archive](docs/archive/).

## 🤝 Contributing

Bug reports, accessibility improvements, documentation fixes and test coverage are welcome.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md).
2. Search existing [issues](https://github.com/SUFISIR/kundlived/issues).
3. For large changes, open an issue first.
4. Include reproduction steps and relevant tests.

**Privacy reminder:** never publish real birth details, private chart screenshots, passwords or tokens in issues or test fixtures. Use synthetic data.

## ⚖️ Licence

KundliVed's own code is licensed under [GNU AGPL-3.0](LICENSE). The bundled Swiss Ephemeris engine has its own licensing terms, and the vendored Three.js 0.188.0 (3D rendering only, lazy-loaded) is MIT-licensed; review [LICENCE-NOTES.md](docs/LICENCE-NOTES.md) and the upstream notices before redistributing it. The software is provided without warranty.

---

<div align="center">

**🪷 Built for clarity. Open to inspection. Respectful of privacy.**

[Open KundliVed](https://kundlived.pages.dev/) · [Star the repository](https://github.com/SUFISIR/kundlived)

</div>
