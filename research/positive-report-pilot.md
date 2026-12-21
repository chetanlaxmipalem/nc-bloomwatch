# NC BloomWatch — historical bloom-report screening (pilot)

**December 17, 2026 • AI-assisted research and code for student/mentor review • not deployed**

## Question
Can BloomWatch's existing Bloom-Favorable Conditions Index (BFCI) identify elevated/high conditions on dates when elevated cyanobacteria were independently reported? Does it flag more of these observations than a simple water-temperature rule?

This is a retrospective screening pilot using previous-day conditions, not a live forecast replay, a clinical/public-health advisory, a model accuracy measure, or a demonstration that the score outperforms a baseline.

## Sources and reproducibility

1. NRDC, state-sourced harmful algal bloom archive: [methodology and Appendix E](https://www.nrdc.org/resources/harmful-algal-blooms), [workbook](https://www.nrdc.org/sites/default/files/state-hab-consolidated-data.xlsx). Of 1,243 NC entries in the downloaded workbook (2012–2018), all were positive outbreak records. Exact waterbody name Lake Mattamuskeet: 48 rows across 20 dates. The included CSV preserves those records' workbook row numbers, dates, coordinates, and outcome labels. No negative labels are present. Archive reports indicate elevated cyanobacteria, not necessarily toxin-confirmed cases.
2. [USGS west station 0208458892](https://waterdata.usgs.gov/monitoring-location/USGS-0208458892/) and [east station 0208458893](https://waterdata.usgs.gov/monitoring-location/USGS-0208458893/), both included in BloomWatch's December 17 snapshot. [Daily temperature query (plus requested unused parameters)](https://waterservices.usgs.gov/nwis/dv/?format=rdb&sites=0208458892,0208458893&startDT=2012-01-01&endDT=2018-12-31&parameterCd=00010,00400,00301,32316,32318,99133,00060&statCd=00003&siteStatus=all) and [daily pH query](https://waterservices.usgs.gov/nwis/dv/?format=rdb&sites=0208458892,0208458893&startDT=2012-01-01&endDT=2018-12-31&parameterCd=00400&statCd=all&siteStatus=all). The returned mean data contained only water temperature; the pH response contained min/max/median; use median only. Only approved (A) records are included. No DO saturation, nitrate, chlorophyll, or flow data were available from these requests. Do not substitute DO concentration for saturation.
3. Open-Meteo [historical weather documentation](https://open-meteo.com/en/docs/historical-weather-api) and [precipitation query](https://archive-api.open-meteo.com/v1/archive?latitude=35.5058333,35.5063889&longitude=-76.2538889,-76.1838889&start_date=2012-01-01&end_date=2018-12-31&daily=precipitation_sum&timezone=America%2FNew_York). Gridded historical modeled rainfall in mm, not direct lake measurements. Requested coordinate order maps to west/east station; response grid points differ by several kilometers from requested coordinates. Require all seven previous days. Use daily mean water temperature and median pH one calendar day before the report. No data from the report day or later used as predictors. Historical final approved data and reanalysis rainfall would not necessarily have been available that day in real time.
4. NC DEQ official station metadata as published by the EPA Water Quality Portal: [west](https://waterqualitydata.epa.gov/provider/STORET/21NC03WQ/21NC03WQ-0208458892/), [east](https://waterqualitydata.epa.gov/provider/STORET/21NC03WQ/21NC03WQ-0208458893/). These independently substantiate the coordinate-sign issue.
5. Existing [BloomWatch model](https://github.com/chetanlaxmipalem/nc-bloomwatch/blob/main/assets/js/model.js), previously inspected December 17; scoring formulas reimplemented in bfci.py from prior sensitivity analysis. Weights unchanged. Threshold 55 is the existing elevated cutoff; baseline is a simple illustrative 25°C rule fixed before calculation, not an established advisory threshold.

## Matching protocol

- Select the exact named lake. Nearest same-waterbody station within 5 km using great-circle distance. Do not choose a more distant station simply because the nearest station lacks data.
- Strict analysis: use archived coordinates unchanged. Cluster multiple reports mapped to the same station on the same date into one station-day; preserve all input row IDs.
- Exploratory QA analysis: only when an archive longitude is positive and reversing its sign puts the coordinate within 100 m of exactly one officially documented NCDEQ station, use the reversed longitude. Preserve original coordinates and correction flag. We identified 16 such records, with two repeated coordinate pairs matching the official station metadata (to within 1 m after accounting for coordinate rounding). This is strong evidence of a sign-entry error, not confirmation of each underlying event date from original sampling sheets. Never apply this rule globally or alter the original workbook.
- Both historical stations began collecting temperature in September 2012. Exclude station-days with no previous-day approved water temperature. Missing inputs remain missing; there is no interpolation or fabrication.
- Coverage-weighted BFCI (not probability) and full-score mathematical bounds are reconstructed using the same formula as the prior audit.
- Compare threshold BFCI ≥ 55 with previous-day water temperature ≥ 25°C on the SAME scored report station-days. Neither is a health advisory.

## Results

| Measure | Strict coordinates | Exploratory sign correction |
|---|---:|---:|
| Source records | 48 | 48 |
| Geographic matches | 26 | 42 |
| Matched distinct station-days | 11 | 27 |
| Previous-day temperature missing | 10 | 13 |
| Scored station-days | 1 | 14 |
| Distinct report dates among scored rows | 1 | 11 |
| BFCI elevated/high | 1/1 | 9/14 (64.3%) |
| Temperature baseline flagged | 1/1 | 9/14 (64.3%) |
| Both flagged / BFCI only / baseline only / neither | 1 / 0 / 0 / 0 | 9 / 0 / 0 / 5 |
| Category potentially ambiguous (proxy-aware bounds) | 1/1 | 14/14 |

In the exploratory analysis, 7 scores were high, 2 elevated, 1 moderate and 4 low. The same 9 observations satisfied both rules and the same 5 did not. Thirteen scored observations had 70% measurement weight (temperature + pH + rain); one had 45% (temperature + rain). The other 13 matched station-days cannot be scored because water temperature was missing, and six report rows lie beyond the proximity boundary. The raw workbook contains no actual negatives. Strict data alone have only one analyzable station-day; the exploratory result should not be interpreted as an independently confirmed sensitivity estimate or evidence of equivalence between models. Reports on the same date and nearby stations are correlated; the sample is small and focused on one lake.

For context only, applying both rules to remaining unlabeled eligible station-days (the corrected analysis) produced BFCI flags on 1,357/4,207 (32.3%) and temperature flags on 1,365/4,207 (32.4%). These are **alert frequencies**, not false-positive rates, specificity, or a dataset of presumed negatives. The unlabelled set may contain known or unknown bloom days, and has a different seasonal composition. Do not compare these rates as if they estimate accuracy.

### Worked example: May 18, 2017 (unaltered coordinates)

Archive report at 35.5000, -76.1760, approximately 1.007 km from the east sensor. Previous day: water temperature 26.6°C, median pH 9.2, previous seven days of modeled rain 25.1 mm. The temperature contribution is 27.2/30; pH proxy contributes 25/25; rain contributes 9.41/15. Total earned 61.61/70; BFCI = 88, High. Full-weight range is about 62–92 (Elevated/High). Temperature baseline also flags. This is one positive report, not proof of model accuracy.

### Example of a missed positive: April 11, 2018 (sign-corrected)

West station: previous-day temperature 11.7°C, median pH 7.6, rain 34.1 mm. Reconstructed BFCI 18 (Low), even though the archive records high cyanobacteria. Mathematical proxy-aware range is about 13–68. East station also scored low, at 19. This is a useful failure case: cool water and sparse proxies may suppress the observed score even when elevated cyanobacteria are reported. Do not claim the lake was safe.

## What should change on the site?

- Keep BFCI weights unchanged pending reliable positive AND negative observations and a held-out validation set.
- Label the index a **screening indicator**, not probability or safety status. Rename any displayed confidence percentage to **measurement coverage**.
- Integrate the previous missingness module with category-uncertainty ranges and missing-input names.
- Link a prominent research-methodology note to this pilot; display the geographic correction decision and source provenance.
- Add a versioned labeled-data workflow with automatic longitude and coordinate sanity checks, manual-review flags, no data fallbacks that pretend to be observations, and tests against known source rows.
- Ask NC DEQ for original complete routine monitoring samples, including observations below bloom criteria, sampling methodology, detection thresholds, coordinates and quality flags. Review the flagged coordinates and original event dates.
- Re-test on comparable independently sampled positives and negatives at additional NC waterbodies; hold out years or waterbodies during model development; compare to simple baselines before claiming improvement. No accuracy, precision, specificity, or false-positive rate is reportable from the current positive-only archive.

## Run locally

```sh
python3 validate.py
python3 -m unittest discover -s tests
```

Python 3.10+ and its standard library are sufficient. No network or credentials required. The first script rebuilds the strict and corrected geolocation CSVs, station-day results, unlabeled scores, and summary JSON files from frozen source extracts. The second tests distance, sign correction, strict rain windows, missing temperature, and regression counts (five tests).

## Student ownership and next steps

- Run the code yourself, choose two rows (one flag and one missed report), calculate the score by hand, explain why data coverage differs from accuracy, and check how station coordinates changed.
- Write your own paragraph on which design choices you agree with or would alter; ask a mentor to review. Disclose AI-assisted analysis and code honestly. Do not present it as wholly independent student research.
- Review the exact repo changes before publishing. This package has not modified the GitHub repository or live site.
