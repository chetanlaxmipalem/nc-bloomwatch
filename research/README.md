# Historical chlorophyll-a proxy pilot — NC BloomWatch
**Study date:** December 17, 2026. AI-assisted working analysis, code, and report for student and mentor review. This is exploratory environmental screening research, not a verified HAB prediction model or public-health warning.

## Research question
Can the existing Bloom-Favorable Conditions Index (BFCI) flag routine samples with chlorophyll-a above 40 µg/L using only previous-day water temperature, previous-day median pH, and the preceding seven days of rainfall? Can a simple alternative generalize to later dates?

Chlorophyll-a measures algae biomass indirectly; it does not distinguish cyanobacteria from other algae, establish that a bloom occurred, or measure toxins. North Carolina historically uses the 40 µg/L chlorophyll criterion for Lake Mattamuskeet's aquatic-life assessment ([2018 list, page 164](https://www.deq.nc.gov/environmental-management-commission/water-quality-committee-meetings/2018/2018-nc-303-d-list-final/download#page=164)). This pilot uses **strictly >40** for high biomass and ≤40 for lower biomass. This classification is not a regulatory impairment determination, a real bloom/non-bloom label, or a swimming recommendation.

## Frozen source data
- [Water Quality Portal laboratory query](https://waterqualitydata.us/data/Result/search?siteid=21NC03WQ-0208458892&siteid=21NC03WQ-0208458893&siteid=21NC03WQ-208458892&siteid=21NC03WQ-208458893&startDateLo=09-20-2012&startDateHi=12-31-2018&dataProfile=biological&mimeType=csv&zip=yes), downloaded December 17, 2026. The biological-profile export contains 818 total routine/field analytical results; 73 are chlorophyll-a, all routine grab samples, EPA 445.0 fluorescence method, units µg/L, final results. No cyanobacterial taxa or abundance data returned. Original compressed data are preserved.
- NC DEQ station aliases: [west new](https://waterqualitydata.epa.gov/provider/STORET/21NC03WQ/21NC03WQ-0208458892/), [west legacy](https://waterqualitydata.epa.gov/provider/STORET/21NC03WQ/21NC03WQ-208458892/), [east new](https://waterqualitydata.epa.gov/provider/STORET/21NC03WQ/21NC03WQ-0208458893/), [east legacy](https://waterqualitydata.epa.gov/provider/STORET/21NC03WQ/21NC03WQ-208458893/). Legacy and new location metadata have identical coordinates for each side; these are tied to the colocated USGS stations.
- [USGS daily mean water temperature](https://waterservices.usgs.gov/nwis/dv/?format=rdb&sites=0208458892,0208458893&startDT=2012-01-01&endDT=2018-12-31&parameterCd=00010,00400,00301,32316,32318,99133,00060&statCd=00003&siteStatus=all), [daily pH statistics](https://waterservices.usgs.gov/nwis/dv/?format=rdb&sites=0208458892,0208458893&startDT=2012-01-01&endDT=2018-12-31&parameterCd=00400&statCd=all&siteStatus=all). Only approved (A) temperature and median pH values. These raw downloads were collected for the preceding historical positive-report pilot.
- [Open-Meteo historical rainfall (CC BY 4.0)](https://archive-api.open-meteo.com/v1/archive?latitude=35.5058333,35.5063889&longitude=-76.2538889,-76.1838889&start_date=2012-01-01&end_date=2018-12-31&daily=precipitation_sum&timezone=America%2FNew_York), reused from the preceding pilot. Gridded modeled weather, not rain gauges. The archived final USGS daily statistics and weather reanalysis were not necessarily available as such on the historical date.
- [Original BloomWatch source](https://github.com/chetanlaxmipalem/nc-bloomwatch/commit/e10b6f55aec0779895485f74d520b4cde8527368), scoring weights and thresholds unchanged. The Python BFCI implementation is checked against actual JavaScript on all retained strict-cohort station-days.

## Protocol
1. Exclude non-routine, non-final, nonnumeric, non-actual, censored, qualified, incorrect-unit, or non-surface samples (>0.5 m). Exclude any nonempty result comments in the primary analysis. Seven samples have the unexplained comment "H"; do not guess its meaning. Also show a sensitivity analysis including those records, which remain unqualified by dedicated qualifier fields.
2. Combine repeat laboratory samples per station and calendar date; preserve source IDs and min, max and median. Assign high/lower class only if all retained samples in that group agree on the >40 criterion; otherwise exclude from classification. Both analyses have zero conflicting labels.
3. Use the prior complete calendar day of approved temperature and median pH, plus the seven previous calendar days of accumulated rainfall. No event-day information or future dates. If needed input is missing, do not invent it. The target chlorophyll measurement never appears among predictors.
4. Compare the unchanged BFCI threshold ≥55; simple temperature threshold ≥25°C; pH threshold ≥8.5 (illustrative comparison, not advisory); and an always-development-majority rule. Use exactly the same complete-case set for every comparison.
5. Fix chronological split: development 2013–2015; holdout 2016–2018. Fit one three-feature standardized class-balanced logistic regression to development rows only (scikit-learn 1.8.0, C=1, liblinear, decision cutoff .5). No hyperparameter search or tuning to holdout. The split was computationally held out, but this is a retrospective exploratory analysis, not a prospectively registered trial. Do not interpret candidate logistic output as calibrated probability.
6. Count high/lower classification outcomes, including missed positives and incorrect flags. Report balanced accuracy, the mean of sensitivity and specificity, because the lake has many high-biomass measurements. The results are for this proxy, not HAB accuracy.

## Results
| Processing | Strict | Including commented rows |
|---|---:|---:|
| Chlorophyll sample rows | 73 | 73 |
| Excluded samples | 7 | 0 |
| Retained samples | 66 | 73 |
| Unique station-days | 51 | 56 |
| High / lower biomass (all retained) | 38 / 13 | 42 / 14 |
| Usable BFCI (temperature present) | 49 | 54 |
| Complete predictor cases | 46 | 51 |
| Development cases | 37 | 37 |
| Held-out cases | 9 | 14 |
| Held-out high / lower | 7 / 2 | 11 / 3 |

### Primary holdout (strict quality exclusion)
| Model | Correct high | Correct lower | Incorrect flag | Missed high | Balanced accuracy |
|---|---:|---:|---:|---:|---:|
| BFCI ≥55 | 2 | 2 | 0 | 5 | 64.3% |
| Temperature ≥25°C | 0 | 2 | 0 | 7 | 50.0% |
| pH ≥8.5 | 2 | 2 | 0 | 5 | 64.3% |
| Always high | 7 | 0 | 2 | 0 | 50.0% |
| Learned logistic | 1 | 2 | 0 | 6 | 57.1% |

The learned model's development balanced accuracy is 72.8% vs 65.9% for BFCI, but it performs worse on the later nine rows. The discrepancy may reflect overfitting, changed conditions, sampling differences, or random variation in a tiny cohort. It is not proof of any one cause. Including the seven commented measurements changes the holdout to 14 station-days: BFCI and logistic each flag 3/11 high samples and correctly leave all 3 lower samples unflagged. These numbers do not establish improvement. One incorrect lower class decision would change strict specificity by 50 percentage points. Lake halves and dates are correlated.

The BFCI's strict holdout ranking AUC is 0.964, but that is from only 7 × 2 positive-negative pairs, with five of seven high-biomass samples below the fixed threshold. Do not interpret the high AUC as robust high accuracy or tune the cutoff on those nine observations. The majority-only rule has 77.8% raw accuracy, yet cannot discriminate between high and low samples. This is why the confusion matrix is more informative.

## Decisions
- Keep the original screening weights and thresholds; no verified prediction improvement was found.
- Explain measurement coverage and mathematically possible missing-input score bounds; these are not probabilistic confidence intervals. Reject future timestamps, invalid readings and negative discharge from scoring.
- Publish the limitations, not an inflated model accuracy claim. Obtain direct cyanobacterial cell-density or toxin sample outcomes, including actual low measurements; widen to other stations/lakes and hold out a new waterbody and new years.
- Have the student reproduce the result, inspect individual misses and explain the outcome in their own words. Accurately disclose AI assistance. The requested update is a review candidate until the repository owner approves publication.

## Reproduce
Python 3.11+ with scikit-learn. From this directory:
```sh
python -m pip install -r requirements.txt
python validate_lab.py
python -m unittest discover -s tests
```
This writes strict and comment-inclusive result CSV/JSON. Inputs are frozen in data/. No network is needed after installing the Python dependency; do not replace the dated raw downloads with live values if reproducing exact results. Keep raw data attribution. The model is an independent Python reimplementation of the BFCI scoring formula, with cross-language parity checked as part of the repository test suite; it is not a replay of deployed snapshots.

## Follow-up: missed cases

[Held-out observation review](holdout_review.html) displays the nine complete-case rows and explains the five misses without changing the scoring model. All five high-biomass misses had previous-day temperature 2.2–19.9 °C and pH 7.3–7.7; this descriptive pattern cannot establish causation. Reproduce the report with `python review_holdout.py` after `python validate_lab.py`.

## Phytoplankton comparison

**Question.** Did the five missed high chlorophyll readings come from different algal communities than the two hits? The available records cannot resolve this. We found zero same-station, same-date composition matches for the nine observations across six test dates. An unmatched record means unknown composition. It cannot stand in for an absence of cyanobacteria.

### Reproduce the comparison

From the repository root, run the following commands with Python 3.12. The comparison itself uses the standard library and archived inputs. Install the dependencies in research/requirements.txt for the full historical test suite.

```sh
python research/compare_plankton.py
python learn/build.py
python -m unittest discover -s research/tests
node --test tests/*.test.mjs
```

[Comparison CSV](data/plankton_comparison.csv) · [Code](compare_plankton.py) · [Student lesson](https://chetanlaxmipalem.github.io/nc-bloomwatch/learn/research.html#composition)

### Sample selection and units

- The AI-assisted transcription uses the [NC DEQ Tar-Pamlico basin lakes report, January 2, 2018, pp. 10–11](https://files.nc.gov/ncdeq/Water%20Quality/Environmental%20Sciences/Reports/TarPam_17.pdf#page=10). [Table 2 extract](data/deq2017_chemistry.csv) contains the individual station rows for photic-zone chlorophyll-a, in µg/L. August blanks stay empty. [Tables 3 and 4 extract](data/deq2017_dominance.csv) records the cyanobacterial share of total density and biovolume and the highest listed genus by each metric. Names follow the report. For July 25, Table 3 also lists Cylindrospermopsis at 34% of density. These are summaries of dominance, not a species inventory.
- Match by local calendar date and station. Per the archived station crosswalk above, 208458892 maps to 0208458892 (west) and 208458893 to 0208458893 (east). Keep PAS0123A separate. Import IDs as text to preserve leading zeros. USGS daily means use approved records only. Blank cells denote unavailable or unmatched data.
- Compare the three composition records against all nine complete strict holdout observations and the DEQ chemistry records. Keep their chlorophyll fields separate. The DEQ table describes the photic zone, whereas the holdout uses surface samples. A matched station and day do not imply the same bottle, depth or time.
- Only the July 25, 2017 west observation has both matching DEQ chlorophyll (140 µg/L) and USGS same-day mean temperature (29.2 °C). Cyanobacteria accounted for 98% of density and 97% of biovolume. East chemistry on July 25 cannot be paired with July 26 composition. May 18 chemistry at the causeway stations cannot be assigned to PAS0123A.
- No model fitting or threshold selection used the DEQ data. Same-day measurements are descriptive only. The comparison retains each original prediction and recalculates a second score with rainfall set to the saturation point of 40 mm. This changes the score input only. It cannot simulate the ecological effects of rain.

### What the five misses tell us

All five had prior-day temperature below 20 °C and pH below 8. With these three inputs the temperature term is below 12 points, the pH term is zero and rain adds at most 15. After scaling by 100/70 and rounding, the score cannot exceed 39 under those conditions. With each observation’s actual temperature and pH, the five maximum-rain scores were 21, 21, 21, 22 and 38. None reaches 55. This explains a scoring limitation. It cannot explain which organisms grew or whether toxins were present.

### Data needed next

NC DEQ [describes a genus-level database and lists contacts](https://www.deq.nc.gov/blog/2024/04/02/dwr-algal-ecologist-helped-collect-data-phytoplankton-now-she-wants-people-use-it). The [USGS 2015 release](https://doi.org/10.5066/F7KK991B) covers a different summer. For a fair comparison seek the same variables for misses, hits and lower readings.

| Dates | Stations | Original outcome |
| --- | --- | --- |
| 2016-01-21 | west and east | two misses |
| 2016-02-27, 2016-04-13, 2016-05-24 | west | three misses |
| 2016-10-19 | west and east | two hits |
| 2017-11-29 | west and east | two lower readings |

Request collection times, station IDs, sampling depths, names at the finest reported taxonomic level, densities, biovolumes, units, detection limits, methods and quality flags. Compare the cyanobacterial share by biovolume first, then by density. Both hits share one date, so any difference may reflect sampling date alone. Additional independent dates covering seasons and sites would be needed before assessing a revised model.
