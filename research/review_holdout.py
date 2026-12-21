#!/usr/bin/env python3
"""Generate a descriptive report from the frozen chronological test cohort.
No weights, thresholds, or class labels are changed.
"""
from pathlib import Path
import csv
from html import escape

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "proxy_station_days_strict.csv"
OUT = ROOT / "holdout_review.html"

def load_rows():
    with DATA.open(newline="") as f:
        rows = [r for r in csv.DictReader(f)
                if r["split"] == "holdout" and r["complete_case"] == "True"]
    assert len(rows) == 9
    assert sum(int(r["target"]) for r in rows) == 7
    assert all(float(r["coverage"]) == 70 for r in rows)
    return rows

def summarize(rows):
    missed = [r for r in rows if r["target"] == "1" and r["bfci_alert"] == "0"]
    flagged = [r for r in rows if r["target"] == "1" and r["bfci_alert"] == "1"]
    lower = [r for r in rows if r["target"] == "0" and r["bfci_alert"] == "0"]
    assert (len(missed), len(flagged), len(lower)) == (5, 2, 2)
    return missed, flagged, lower

def render(rows):
    missed, flagged, lower = summarize(rows)
    table = ""
    plot = ""
    for r in rows:
        side = "West" if r["station_id"] == "0208458892" else "East"
        label = escape(r["sample_date"] + " · " + side)
        chl = float(r["chlorophyll_median_ug_l"])
        score = int(r["bfci_score"])
        status = "High · missed" if r in missed else ("High · flagged" if r in flagged else "Lower · unflagged")
        kind = "missed" if r in missed else ("flagged" if r in flagged else "lower")
        plot += f'<div class="plotrow {kind}"><div>{label}</div><div class="track"><div class="bar" style="width:{score}%"></div><i class="threshold"></i></div><strong>{score}</strong><span>{chl:g} µg/L · {status}</span></div>'
        table += f'<tr><th scope="row">{label}</th><td>{chl:g}</td><td>{float(r["water_temp_c"]):g}</td><td>{float(r["ph"]):g}</td><td>{float(r["rain7_mm"]):g}</td><td>{score}</td><td>{status}</td></tr>'
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BloomWatch — Held-out observations</title>
<style>
:root{{color-scheme:light;--deep:#0e3446;--teal:#2b7a8c;--line:#cfdcd8;--mist:#eef3f1;--warn:#a85e29}}
*{{box-sizing:border-box}}body{{font:16px/1.55 system-ui,sans-serif;color:#1c2b30;background:var(--mist);margin:0}}
header{{background:var(--deep);color:white;padding:2.5rem 1rem}}main,header div{{max-width:1050px;margin:auto}}
header a{{color:#bcebf1}}h1{{font-size:clamp(1.9rem,5vw,3rem);line-height:1.1;margin:.5rem 0}}
main{{padding:1rem}}section{{background:white;padding:clamp(1rem,3vw,2rem);margin:1rem 0;border:1px solid var(--line);border-radius:8px}}
h2{{color:var(--deep);margin-top:0}}a{{color:#155b6b}}.numbers{{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:.75rem}}
.stat{{background:#eef3f1;padding:1rem;border-radius:6px}}.stat strong{{font-size:2rem;display:block;color:var(--deep)}}
.plotrow{{display:grid;grid-template-columns:145px minmax(70px,1fr) 32px 185px;align-items:center;gap:.7rem;margin:.6rem 0;font-size:.86rem;min-height:25px}}
.track{{background:#e6eeec;height:15px;position:relative;border-radius:2px;overflow:hidden}}
.bar{{height:100%;background:var(--teal)}}.missed .bar{{background:var(--warn)}}.lower .bar{{background:#687e85}}
.threshold{{position:absolute;top:0;bottom:0;left:55%;border-left:2px dashed var(--deep)}}
.legend{{font-size:.9rem;color:#425a61}}.scroll{{overflow:auto}}table{{width:100%;border-collapse:collapse;min-width:720px;font-size:.9rem}}
td,th{{padding:.6rem;text-align:left;border-bottom:1px solid var(--line)}}thead{{background:#e6eeec}}
.callout{{border-left:4px solid var(--warn);padding:.5rem 1rem;background:#fcf0e4}}
@media(max-width:620px){{.plotrow{{grid-template-columns:112px 1fr 28px;gap:.4rem}}.plotrow span{{grid-column:2/4}}}}
</style></head>
<body><header><div><a href="../index.html#research">← BloomWatch research</a><h1>Why did the screen miss high biomass?</h1><p>Lake Mattamuskeet · 9 complete held-out station-days · 2016–2018</p></div></header>
<main><section><h2>Result</h2><div class="numbers"><div class="stat"><strong>2/7</strong>High-biomass observations flagged</div>
<div class="stat"><strong>5/7</strong>High-biomass observations missed</div><div class="stat"><strong>2/2</strong>Lower-biomass observations unflagged</div></div>
<p>High biomass means sampled chlorophyll-a above 40 µg/L. This proxy does not identify cyanobacteria, toxins, or confirmed harmful blooms. Four of nine classifications were correct; the cohort is too small for a reliable accuracy estimate.</p></section>
<section><h2>Individual observations</h2><p class="legend">Bar = BFCI score (0–100); dashed line = original flag threshold (55). Labels show measured chlorophyll-a and the observed outcome. Bars describe the existing score, not a probability.</p>{plot}
<div class="scroll"><table><caption>Complete held-out cases (each row is a station-day)</caption><thead><tr><th scope="col">Sample date / station</th><th scope="col">Chl-a µg/L</th><th scope="col">Prior-day °C</th><th scope="col">Prior-day pH</th><th scope="col">Prior 7-day rain mm</th><th scope="col">BFCI</th><th scope="col">Outcome</th></tr></thead><tbody>{table}</tbody></table></div></section>
<section><h2>Interpretation</h2><ul><li>All five missed high-biomass station-days had previous-day temperature between {min(float(r['water_temp_c']) for r in missed):g} and {max(float(r['water_temp_c']) for r in missed):g} °C, and pH between {min(float(r['ph']) for r in missed):g} and {max(float(r['ph']) for r in missed):g}. The pH scoring rule contributes zero below 8 and cool temperatures receive relatively low weight.</li>
<li>On April 13, 2016, measured chlorophyll-a was 150 µg/L yet the score was only 13. On May 24, even heavy antecedent rainfall (104.5 mm) did not push the score above the flag threshold.</li>
<li>The two flagged high observations had pH 9.0 and 9.2 on October 19, 2016. A high pH can be consistent with photosynthetic activity, but does not prove a harmful bloom or establish causation.</li>
<li>All nine station-days had 70% nominal factor coverage: temperature, a pH-only algae proxy and rainfall. Nitrate, flow, and additional algae proxies were absent. Missing inputs, species, season and station variability could contribute to the results. These are possible explanations, not established causes.</li></ul>
<p class="callout"><strong>Decision:</strong> do not lower the threshold based on these nine already inspected cases. Retain the original model until independent data can test a proposed change, and seek cyanobacterial cell counts or toxin results rather than substituting chlorophyll for toxicity.</p>
<p><a href="README.md">Methods and data sources</a> · <a href="data/proxy_station_days_strict.csv">Source station-day results</a> · <a href="review_holdout.py">Report generator</a></p>
<p>AI-assisted analysis and report for student review. Educational screening only; not a public-health advisory, a validated predictor, or evidence of safe water.</p></section></main></body></html>"""

if __name__ == "__main__":
    OUT.write_text(render(load_rows()), encoding="utf-8")
    print(f"Wrote {OUT.name}")
