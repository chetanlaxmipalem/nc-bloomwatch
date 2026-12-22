# NC BloomWatch 🌊🟢

**An open STEM dashboard for understanding and monitoring harmful algal bloom (HAB) conditions in North Carolina waters.**

BloomWatch pulls recent water-quality sensor data from USGS monitoring stations across North Carolina, adds rainfall from Open-Meteo, and scores each station with a transparent **Bloom-Favorable Conditions Index**. The site also explains how blooms form, what the index means and doesn't mean, how to protect local waterways, and includes a short game, **Runoff Rescue**.

> ⚠️ **BloomWatch describes *conditions*, not confirmed blooms.** Only a lab test of a water sample can confirm a bloom or toxins. For official information, use the [NC DEQ Algal Bloom page](https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/algal-blooms) and [NC DHHS: Algal Blooms](https://www.dph.ncdhhs.gov/algal-blooms).

---

## Features

| | |
|---|---|
| 🗺️ **Interactive NC map** | Locked to North Carolina, with areas outside the state dimmed. USGS stations are shown as lettered circles (L/M/E/H) and 28 major lakes, rivers and sounds as diamonds. |
| 🔎 **Search & filter** | Search by lake, river, basin, county or station ID. Filter by level. Works by keyboard and screen reader. |
| 📊 **Dashboard** | Index gauge, measurement coverage and missing-data sensitivity, a breakdown of each factor, and the latest readings with **timestamp, USGS approval status and qualifiers**. Charts show 60-day water temperature and streamflow, plus 14 days of rain and a 3-day forecast. Every chart has a data table. |
| 🔬 **How blooms form** | Four illustrated steps, safety guidance (especially for dogs), and links to report a bloom to NC DEQ. |
| 🧮 **Model explainer** | The full formula, weights, thresholds, coverage rules and limitations. |
| 🌱 **Take action** | Practical, NC-specific ways to reduce nutrient runoff. |
| 🎮 **Runoff Rescue** | Eight everyday decisions (fertilizer, pet waste, watering, buffers, leaves, downspouts, car washing, septic). Each choice gives instant feedback, a score, a progress bar and a lake that visibly clears or turns green. |
| 🧾 **Transparency panel** | Shows the snapshot's mode (LIVE or SAMPLE), when it was generated, notes, and any fetch errors. |

---

## How the data flow works

```
GitHub Action (every 3 h, on push, or manually)
  └─ scripts/fetch_data.py   ──►  USGS Water Data APIs (latest-continuous, daily, monitoring-locations)
                              ──►  Open-Meteo forecast API (past 14 days + 3-day forecast)
                              ──►  writes data/latest.json
  └─ deploys the whole site to GitHub Pages

Browser
  └─ loads data/latest.json  ──►  if missing/failed: data/sample-snapshot.json + a yellow SAMPLE banner
  └─ computes the index in assets/js/model.js (the only implementation of the model)
  └─ fetches live Open-Meteo weather directly when you select a water body
```

**Why a GitHub Action instead of calling APIs from the browser?** It keeps an optional API key secret, avoids browser cross-origin issues, stays within rate limits (one fetch serves every visitor), and gives one consistent, timestamped snapshot.

### Data sources

| Source | What we use | License / notes |
|---|---|---|
| [USGS Water Data APIs](https://api.waterdata.usgs.gov/) (`/ogcapi/v0`) | Latest continuous values for NC stations. Parameter codes: water temperature `00010`, discharge `00060`, dissolved oxygen `00300`/`00301`, pH `00400`, chlorophyll fluorescence `32316`/`32318`, phycocyanin `32319`/`32321`, nitrate+nitrite `99133`. Also daily means (stat `00003`) for trends, and station names. | Public domain. Recent data are **provisional** and may be revised. |
| [Open-Meteo](https://open-meteo.com/) | Daily precipitation, max air temperature and current conditions | CC BY 4.0; free for non-commercial use. These are weather-model values, **not rain-gauge measurements**. |
| [NC DEQ Division of Water Resources](https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/algal-blooms) | Linked, not copied. The Fish Kill & Algal Bloom Dashboard's feature service requires a sign-in token. | Official bloom reports and sampling results. |
| US Census Bureau cartographic boundaries via [`us-atlas`](https://github.com/topojson/us-atlas) v3 | NC outline (`data/nc-boundary.geojson`) | Public domain |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles, [Leaflet](https://leafletjs.com) 1.9.4 (vendored in `assets/vendor/leaflet`) | Base map and map library | ODbL / BSD-2 |

> **Why not the old `waterservices.usgs.gov`?** USGS is retiring it. Requests have been deliberately slowed since **Nov 16, 2026**, and the service is scheduled to shut down permanently on **Feb 22, 2027** ([USGS blog](https://waterdata.usgs.gov/blog/wdfn-waterservices-degradation/)). BloomWatch uses the new API.

### Parameter-code safety check
`fetch_data.py` looks up each parameter code's official name and only feeds it to the model if the name contains the expected keyword (for example, "chlorophyll"). If USGS's name for a code doesn't match, the reading is stored as `other_<code>`. It is still shown on the site, but labelled "unverified parameter · not used".

---

## The model: Bloom-Favorable Conditions Index (0–100)

A rule-based screening index. Each factor is scored from 0 to 1, then weighted:

| Factor | Weight | Scoring (0 → 1) | Basis |
|---|---|---|---|
| Water temperature | 30 | <15 °C → 0 · 20 → 0.4 · 25 → 0.8 · ≥28 → 1 | Many bloom-forming cyanobacteria grow fastest above ~25 °C (Paerl & Huisman 2008, *Science* 320:57–58) |
| Algal activity signals | 25 | Strongest of: chlorophyll ÷ 40 µg/L · DO saturation 100 % → 0, ≥140 % → 1 · pH 8 → 0, ≥9 → 1 | NC chlorophyll-a standard of 40 µg/L and pH range of 6.0–9.0 ([15A NCAC 02B .0211](https://regulations.justia.com/states/north-carolina/title-15a/chapter-02/subchapter-b/section-0200/section-02b-0211)). Daytime oxygen supersaturation and high pH are signs of intense photosynthesis. |
| Nitrate + nitrite | 15 | 0 → 0 · ≥1.5 mg/L N → 1 | Nutrient supply |
| 7-day rainfall | 15 | 0 → 0 · ≥40 mm → 1 | Runoff carries nutrients into waterways |
| Low flow | 15 | discharge ÷ 30-day median: ≥2× → 0 · 1× → 0.5 · ≤0.5× → 1 | Still water lets algae accumulate |

```
Index = 100 × Σ(weight × score) ÷ Σ(weights of factors with data)
```

- **Levels:** 0–29 Low · 30–54 Moderate · 55–74 Elevated · 75–100 High
- **Measurement coverage** is the share of factor weight represented. The displayed mathematical sensitivity range varies missing factors and missing algae proxies from their feasible model minima to maxima; it is not a probability or accuracy metric.
- **No index** is computed without a water-temperature reading from the last 72 hours.
- Readings older than 72 h are shown but greyed out and excluded from the index.

### Limitations (please read)
- The thresholds come from published bloom science and NC standards, but **the index has not been validated for predicting confirmed harmful blooms**. Treat it as an educational screening tool.
- **Phosphorus**, often the key nutrient in freshwater, isn't measured by continuous sensors.
- Fluorescence-based chlorophyll is an **estimate**, not a lab chlorophyll-a result.
- Only a few NC stations measure more than temperature and flow, so many scores have limited measurement coverage.
- A sensor measures one spot, while blooms are patchy and move with the wind. Blooms can also form in cool water.
- The Runoff Rescue lake meter is a teaching device, not a model.

---

## Envirothon teaching module

The [Aquatic Ecology Field Lesson](envirothon/) is a beginner-friendly 45-minute supplemental team activity covering nutrient enrichment, water chemistry, watershed impacts, live station interpretation and historical model limitations. It includes a printable comparison worksheet, ten original practice questions and a facilitator guide. It does not replace official NC Envirothon study materials.

## Lessons

The [lesson pages](learn/) cover biology tutoring, all five Envirothon subjects, robotics mentoring and research planning. Text is in `learn/content.py` and `learn/build.py`; run `python3 learn/build.py` to rebuild. Built with AI help. The workshop plan and beginner course are proposals and have not been taught yet.

## Exploratory historical research

- [Routine lab chlorophyll-a proxy pilot](research/README.md): 73 sample records, 51 quality-screened station-days, 46 complete cases. On nine chronological holdout cases, the existing rule flagged 2/7 high-biomass samples, with 2/2 lower-biomass samples not flagged. A learned model did not improve the holdout result. These are biomass-proxy results, NOT harmful-bloom prediction accuracy.
- [Missed-observation review](research/holdout_review.html): all nine complete held-out records, visual score comparison and five missed high-biomass cases.
- [Prior historical positive-report pilot](research/positive-report-pilot.md): strict and exploratory location-sign correction analyses.
- [Missing-data sensitivity audit](research/missing-data-audit.md): mathematical bounds and ambiguity. The dashboard now shows these bounds for scored sensors.

Research scripts, frozen inputs, source attributions, and generated outputs are included in the research directory. AI-assisted work for student/mentor review; no new scoring weights selected.

## Project structure

```
nc-bloomwatch/
├── index.html                  # single-page site (semantic sections + skip link)
├── assets/
│   ├── css/styles.css          # design system, responsive layout, focus styles, reduced-motion
│   ├── js/
│   │   ├── config.js           # URLs, thresholds for UI, labels — edit here
│   │   ├── model.js            # the index (pure functions, unit-tested)
│   │   ├── app.js              # data loading, map, search, dashboard
│   │   ├── charts.js           # dependency-free SVG charts + data tables
│   │   └── game.js             # Runoff Rescue
│   └── vendor/leaflet/         # Leaflet 1.9.4 (BSD-2)
├── data/
│   ├── nc-boundary.geojson     # NC outline
│   ├── waterbodies.json        # 28 major NC water bodies (approximate centers)
│   ├── sample-snapshot.json    # SYNTHETIC fallback data (ids start with SAMPLE-)
│   └── latest.json             # generated by the Action (git-ignored)
├── scripts/
│   ├── fetch_data.py           # USGS + Open-Meteo → data/latest.json (stdlib only)
│   └── make_sample.py          # regenerates the sample file
├── tests/model.test.mjs        # node --test
└── .github/workflows/deploy.yml
```

---

## Run it locally

Requirements: Python 3.9+ (Node 18+ only needed for tests).

```bash
git clone https://github.com/<your-username>/nc-bloomwatch.git
cd nc-bloomwatch

# optional: fetch a real live snapshot (works without a key, but a free key avoids rate limits)
export USGS_API_KEY=your_key_here          # Windows PowerShell: $env:USGS_API_KEY="your_key_here"
python3 scripts/fetch_data.py

# serve the folder (ES modules need http://, not file://)
python3 -m http.server 8000
# open http://localhost:8000
```

Without `data/latest.json`, the site automatically uses the sample file and shows the SAMPLE banner.

Run the tests:

```bash
node --test tests/*.test.mjs
```

---

## Publish on GitHub Pages (step by step)

1. **Create the repository.** On GitHub, click **New repository** and name it `nc-bloomwatch`. Make it **Public** (free GitHub Pages needs a public repo). Don't add a README, since this project has one.
2. **Push the code** from this folder:
   ```bash
   cd nc-bloomwatch
   git init -b main          # skip if the folder is already a git repo
   git add .
   git commit -m "NC BloomWatch"
   git remote add origin https://github.com/<your-username>/nc-bloomwatch.git
   git push -u origin main
   ```
   *(No command line? On the empty repo page, choose **uploading an existing file** and drag in everything inside the folder, including the hidden `.github` folder. Or use GitHub Desktop.)*
3. **Turn on Pages via Actions.** Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. **(Recommended) Add a free USGS API key.** Sign up at <https://api.waterdata.usgs.gov/signup/>. Then go to **Settings → Secrets and variables → Actions → New repository secret**, name it `USGS_API_KEY`, and paste the key.
5. **Run the workflow.** Open the **Actions** tab, select **Fetch NC data and deploy to GitHub Pages**, and click **Run workflow** (it also runs automatically on every push).
6. **Visit your site** at `https://<your-username>.github.io/nc-bloomwatch/`. The URL is also shown in the workflow's *deploy* step. The hero status pill should say **Live snapshot**.
7. **Check the data.** The *Summarize snapshot* step in the Action log prints the number of sites and any errors. The site's **Data & sources** section shows the same fetch log.

### Keeping it updated
- The workflow refreshes data every 3 hours (`cron: "17 */3 * * *"`, UTC). GitHub can delay scheduled runs.
- **GitHub pauses scheduled workflows after 60 days with no repository activity.** Push any commit, or re-enable the workflow in the Actions tab.
- If a run can't reach USGS, the site shows an "unavailable" state with sample data instead of failing silently. If the snapshot is more than 12 hours old, the status pill turns orange.

### Configuration
| Setting | Where |
|---|---|
| Refresh schedule | `.github/workflows/deploy.yml` → `cron` |
| Stale-data warning, nearby-station radius, map bounds, tile server | `assets/js/config.js` |
| Model weights and thresholds | `assets/js/model.js`. Also update the tables in `index.html` and this README, then run the tests. |
| Parameter codes | `PARAMETERS` in `scripts/fetch_data.py` |
| Number of stations with trend charts | `MAX_TREND_SITES` env var (default 40) |
| Water-body list | `data/waterbodies.json` |

---

## Accessibility
- Skip link, semantic landmarks, visible focus rings, and descriptive labels for all controls
- Risk levels never rely on color alone: each has a letter (L/M/E/H) and a word
- Every chart has a text summary (`aria-label`) and a data table
- A keyboard-accessible list mirrors the map
- Respects `prefers-reduced-motion`, has responsive layouts down to 320 px, and uses Public Sans, a highly readable public-domain font from the US government

## Credits
- Data: U.S. Geological Survey; Open-Meteo.com (CC BY 4.0); US Census Bureau; © OpenStreetMap contributors.
- Science: Paerl, H.W. & Huisman, J. (2008). *Blooms Like It Hot.* Science 320(5872):57–58. NC Administrative Code 15A NCAC 02B .0211.
- Guidance: NC DEQ Division of Water Resources; NC DHHS Division of Public Health.

## License
Code is released under the MIT License (see `LICENSE`). Data remain under their providers' terms.

*BloomWatch is an independent educational project and is not affiliated with or endorsed by USGS, NC DEQ, NC DHHS or Open-Meteo.*
