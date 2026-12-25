# ✨ KundliVed

<p align="center">
  <strong>Open, auditable Vedic astrology — calculated in your browser.</strong><br>
  Clear conventions. Visible methods. Privacy-first by design.
</p>

<p align="center">
  <a href="https://github.com/SUFISIR/kundlived/actions/workflows/verify.yml"><img src="https://github.com/SUFISIR/kundlived/actions/workflows/verify.yml/badge.svg?branch=main" alt="CI status"></a>
  <img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL 3.0">
  <img src="https://img.shields.io/badge/hosting-Cloudflare%20Pages-orange" alt="Cloudflare Pages">
  <img src="https://img.shields.io/badge/engine-Swiss%20Ephemeris%203.02.00-6b46c1" alt="Swiss Ephemeris 3.02.00">
</p>

🌐 **Live site:** [kundlived.pages.dev](https://kundlived.pages.dev/) · 💻 **Source:** [GitHub](https://github.com/SUFISIR/kundlived)

---

## 🪷 What is KundliVed?

KundliVed is a free Vedic birth-chart and Panchang platform. The chart engine runs locally in the visitor's browser using WebAssembly. The project publishes its calculation conventions, benchmark fixtures, corrections and source code so results can be inspected rather than accepted on trust.

## ⭐ Core principles

- 🔒 **Local-first calculations:** birth data is processed on the visitor's device.
- ☁️ **Optional cloud check:** the Render verification API is opt-in and off by default. When enabled, birth date, time and coordinates are sent for that one comparison; request bodies are not persisted by the API.
- 🍪 **Analytics choice:** Google Analytics is disabled until the visitor opts in. Cloudflare Web Analytics is separate and cookieless.
- 🧭 **Visible conventions:** ayanamsa, node convention, house system, engine version and applied time-zone information are shown with the chart.
- 🧪 **Tested openly:** golden-chart fixtures, engine checks, browser tests and published benchmark results live in this repository.
- ♿ **Accessible UI:** keyboard focus, responsive layouts and reduced-motion support are part of the interface.

## 🪐 Features

| Area | What it includes |
|---|---|
| Birth chart | D1, D9 and other divisional charts, planetary positions and chart receipts |
| Timing | Vimshottari dasha, transits, Panchang and daily timings |
| Traditional systems | KP, Lal Kitab, Jaimini and selected classical calculations |
| Verification | Published benchmark, correction log and optional cloud cross-check |
| Privacy | Local profiles, no account, no advertising, opt-in analytics |
| Public data | Static Panchang JSON, guides and embeddable widgets |

## 🧰 Technology

- **Frontend:** HTML, CSS, modern JavaScript modules
- **Astronomy:** Swiss Ephemeris **3.02.00**, JPL DE441 basis, via swe3wasm 3.2.0 WebAssembly
- **Reference and QA:** PyJHora is an offline development/reference tool; it is not the engine shipped to site visitors
- **API:** FastAPI on Render for the optional verification endpoint
- **Hosting:** Cloudflare Pages
- **Automation:** GitHub Actions

> **Version clarity:** older commits may mention Swiss Ephemeris 2.10.03 / DE431 or swisseph-wasm 1.1.0. Those refer to the previous engine generation and are retained as historical Git records. The current browser engine is Swiss Ephemeris 3.02.00 / DE441 through swe3wasm 3.2.0. See [engine version history](docs/ENGINE-VERSION-HISTORY.md).

## 🚀 Run locally

You need Python 3 for a simple static server. No build step is required for the website.

```bash
git clone https://github.com/SUFISIR/kundlived.git
cd kundlived
python3 -m http.server 8931 --directory site
```

Open http://127.0.0.1:8931.

## 🧪 Quality checks

GitHub Actions is the canonical CI gate. The full test matrix includes browser checks, engine regression suites and API verification.

See [QA documentation](qa/README.md) and the workflow files in [.github/workflows/](.github/workflows/).

## 🗂️ Repository map

| Path | Purpose |
|---|---|
| api/ | FastAPI verification service |
| docs/ | Architecture, licensing, project docs, audits and design notes |
| engine-test/ | Engine feasibility and reference experiments |
| qa/ | Golden charts, regression fixtures and manual QA |
| site/ | Static production website and browser engine |
| tools/ | Data generation and maintenance utilities |
| .github/workflows/ | CI, verification and scheduled maintenance |

## 📚 Project documentation

- 📘 [Documentation index](docs/README.md)
- ⚖️ [Licence notes](docs/LICENCE-NOTES.md)
- 🕰️ [Engine version history](docs/ENGINE-VERSION-HISTORY.md)
- 🧪 [QA guide](qa/README.md)
- 🚢 [Deployment guide](docs/project/DEPLOY.md)
- 🧩 [Feature history](docs/project/FEATURES-ADDED.md)
- 📊 [Final project report](docs/project/FINAL-REPORT.md)
- 🔎 [SEO audit](docs/project/SEO-AUDIT.md)
- 🛠️ [Corrections log](https://kundlived.pages.dev/guides/corrections)
- 📐 [Accuracy and benchmark notes](https://kundlived.pages.dev/guides/accuracy)

## ⚖️ Licence

KundliVed's own code is licensed under **GNU AGPL-3.0**. The bundled Swiss Ephemeris engine is distributed under **AGPL-3.0-or-later** (or Astrodienst's separate Professional Licence). Review [LICENSE](LICENSE), [licence notes](docs/LICENCE-NOTES.md), and the upstream notices shipped beside the engine. The software is provided without warranty.

## 🤝 Contributions

Issues and pull requests are welcome. Please include the affected page or calculation, a reproducible example, expected behaviour and test coverage. Do not include real people's birth details in public issues or test fixtures without their explicit permission.

---

<p align="center">Made with 🪷 care for transparent calculations and user privacy.</p>
