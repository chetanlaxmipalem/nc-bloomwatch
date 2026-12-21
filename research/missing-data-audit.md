# NC BloomWatch — missing-data audit, December 17, 2026

**AI-assisted working material for review by the student and mentors.** Not yet integrated into the public site. This is a sensitivity audit, not validation of predictive accuracy or a health advisory.

## 1. Research question
How sensitive is the current Bloom-Favorable Conditions Index (BFCI) to missing measurements? When a factor is missing, BFCI divides earned points by the weights of measured factors (instead of 100). That preserves comparability only under additional assumptions. A partial set of available factors can produce a different category than a hypothetical fully measured set.

## 2. Data and provenance

- Existing model: https://github.com/chetanlaxmipalem/nc-bloomwatch/blob/main/assets/js/model.js (main; inspected December 17, 2026; last model-file commit ad287b5).
- Source snapshot: https://chetanlaxmipalem.github.io/nc-bloomwatch/data/latest.json (generation timestamp 2026-12-17T17:56:15+00:00, live mode, no reported fetch errors). This URL updates; the included CSVs freeze **derived scoring inputs**, not the raw JSON. Original individual reading timestamps and flags are not preserved in the CSV. Direct source feeds are USGS Water Data and Open-Meteo (modelled rainfall, not rain-gauge measurements).
- Current data: all 38 site records; 29 had eligible fresh water temperature readings (as evaluated at the snapshot timestamp using existing 72-hour rule). No fresh chlorophyll, nitrate or DO saturation inputs were present among scored sites; blanks are missing values, not zero. pH was the only available algal activity proxy at 12 scored sites. One unscored site was a groundwater well. Site types condensed to Stream / Lake / Well for this snapshot.
- Historical check: 26 non-well sites with a single finite water-temperature trend value per day, December 10–16. We retained only dates with exactly one daily temperature record (duplicate rows excluded). Seven-day modeled rain was summed over the seven calendar days ending the day before the test date, excluding forecast records. Discharge uses a single daily record; its reference median is computed from the preceding 30 calendar days with at least 25 distinct single-record days. No historical algal activity or nitrate series was present in this snapshot; therefore those factors remain absent. Historical inputs are rounded for storage (rain to 3 decimal places, median to 4); reproduced aggregate counts match the original computation. This is a reconstruction with different temporal resolution from current readings, not an exact replay of earlier deployed snapshots.
- These are a convenience sample of wintertime observations. Repeated station-days are correlated, and neither data file contains independent bloom labels.

## 3. Calculating uncertainty

For each factor, the original weights are 30 temperature, 25 algae signals, 15 nitrate, 15 rain, 15 flow.

Let E = the sum of measured factor scores times their weights; W = the sum of measured factor weights (out of 100).

- Current BFCI = 100 × E / W (rounded like JavaScript).
- Full-score factor-only lower bound = E.
- Full-score factor-only upper bound = E + (100 − W).

These are mathematical bounds under the existing scoring rules assuming an unmeasured factor could score anywhere from zero to one. They do not assign probabilities or assert that either extreme is ecologically likely. A category is marked uncertain when the endpoints are in different categories, after applying the original rounding rule and thresholds (30, 55, 75).

A subtle additional gap exists within the algae factor, which is the maximum of chlorophyll, DO saturation, and pH scores. If only pH was measured, the full set could yield a higher maximum. The more conservative proxy-aware upper bound adds the remaining possible algae points when at least one proxy is missing. It does not add algae weight twice when all proxies are missing.

## 4. Results

| Measure | 17 Dec live | 10–16 Dec retrospective |
|---|---:|---:|
| Site records or station-days | 38 | 182 |
| Scored | 29 | 182 |
| Stations represented | 38 (29 scored) | 26 |
| Low | 22 | 138 |
| Moderate | 7 | 44 |
| Elevated/high | 0 | 0 |
| Category could vary (factor-only bounds) | 24/29 (82.8%) | 182/182 (100%) |
| Category could vary with algae subfactor missingness | 29/29 (100%) | 182/182 (100%) |

Live coverage: 3 scores at 45%, 14 at 60%, 5 at 70%, 7 at 85%. Coverage averaged 66.2% by weight, not 66.2% model accuracy. The retrospective coverages were 42 rows at 45% and 140 rows at 60%; those historical scores use only temperature, rain and sometimes flow by construction. No independent validation or false-positive rate can be inferred.

### Worked example — Hyco River below Abay Dam (USGS 02077303), December 17
Water temperature: 10.4 °C (0/30); rain: 42.6 mm (15/15); discharge: 0.84 ft³/s versus 1.42 ft³/s median (13.63/15). No fresh algal activity or nitrate input. E = 28.63, W = 60. BFCI = 48 (Moderate). Full-score bounds are 28.63–68.63, displayed as 29–69. The low/moderate/elevated labels are possible **mathematically**. Not a measurement of bloom presence or risk probability.

## 5. Proposed transparent improvement (not yet deployed)

The additive module `assets/js/uncertainty.mjs` takes the existing `computeIndex(inputs)` output and the same model inputs; it adds missingness bounds and a category-uncertainty flag without altering the model weights or current score. The tests explicitly check synthetic all-data, no-data, and partial-proxy scenarios. The proposal is to relabel existing “confidence” as **measurement coverage**, show an uncertainty range with its meaning, list missing inputs, and avoid describing a low score as safe.

Example integration in the existing `app.js` (review the call site and escaping before integration):
```js
import { missingnessBounds } from "./uncertainty.mjs";

const original = computeIndex(inputs);
const range = missingnessBounds(original, inputs);
// Show original score and coverage; if range.categoryUncertain,
// add "Category uncertain due to missing measurements".
// Display range.roundedLow + "–" + range.roundedHigh with range.note.
```

Keep this module and the existing calculation separate until the owner reviews it; do not claim predictive improvement. Further code audit priorities: reject future timestamps and non-finite values, review station type (exclude groundwater wells from surface-water screening), verify flow behavior in tidal systems/zero medians, and check nutrient and chlorophyll units.

## 6. Reproduce locally

From this package folder:
```sh
python3 audit.py
node --test tests/uncertainty.test.mjs
```
Python uses only its standard library; Node's tests use the built-in test runner. Scripts recalculate the scores and write results CSVs. Empty values are intentional. This is an independent reimplementation of the observed scoring rules, not execution of all original repo code.

## 7. Next research phase: independent outcome check
1. Ask NC DEQ or the conservation reviewer for date-stamped, geolocated field-verified bloom/non-bloom observations, sample type and quality flags. A missing report is not a confirmed negative.
2. Predefine geographic and temporal matching rules. Prefer same waterbody and proximity; do not match an unrelated river gauge solely because it is nearby. Record unmatched cases rather than fabricate inputs.
3. Obtain historical USGS daily/continuous measurements and historical rainfall only from dates at or before observations. Keep held-out sites/dates separate if adjusting weights. Define whether testing contemporaneous screening or a future forecast; the current BFCI is contemporaneous.
4. Compare BFCI with a simple water-temperature baseline, document coverage, calculate sensitivity/specificity only on confirmed positives and confirmed negatives, and report sample counts. If labels are sparse, report descriptive results rather than accuracy.
5. Request mentor review; track which feedback the student implements and why.

Independent sources to pursue:
- NC DEQ bloom reporting and field response: https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/algal-blooms
- NC DEQ 2025 Neuse monitoring appendix: https://www.deq.nc.gov/water-quality/water-sciences/2025-almp-neuse-report-appendix
- NC DEQ historical monitoring: https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/intensive-survey-branch-isb/ambient-lakes-monitoring-reports
- NC DEQ Falls and Jordan Lakes monitoring: https://www.deq.nc.gov/about/divisions/water-resources/water-sciences-section/intensive-survey-branch-isb/falls-and-jordan-lakes-monitoring
- USGS Water Data: https://api.waterdata.usgs.gov/
- Open-Meteo: https://open-meteo.com/ (attribution; historical gridded weather estimates)
- For local context, NC DEQ's 2025 Lake Norman notification: https://www.deq.nc.gov/news/press-releases/2025/06/19/ncdeq-advises-public-avoid-algal-blooms-lake-norman — this is a reported bloom case, not a verified negative set.

## 8. Your learning checklist
Explain why 30 points earned out of 60 available becomes 50, why missing does not mean zero, and why a 30–70 mathematical range is not a 30–70% chance of a bloom. Independently rerun the scripts and inspect the Hyco row. Then explain, in your own words, how you would test whether a change improves real-world performance. Accurately disclose AI assistance in the analysis and code; do not claim generated work as solely yours.
