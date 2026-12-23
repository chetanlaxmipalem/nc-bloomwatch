"""Offline, retrospective crosswalk. Never use same-day biology to make a forecast."""
import csv
from datetime import date
from historical_inputs import DATA, rdb
from validate_lab import STATIONS, THRESHOLD, BFCI_THRESHOLD
from bfci import evaluate

OUTPUT = DATA / "plankton_comparison.csv"


def records(name):
    with (DATA / name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def index(rows):
    """Match only documented station aliases on the exact same local calendar day."""
    result = {}
    for row in rows:
        station = row["station"]
        key = (STATIONS.get("21NC03WQ-" + station, station), date.fromisoformat(row["date"]))
        if key in result:
            raise ValueError(f"Duplicate station and date {key}")
        result[key] = row
    return result


def compare():
    algae = index(records("deq2017_dominance.csv"))
    if not algae:
        raise ValueError("No DEQ composition records")
    columns = [k for k in next(iter(algae.values())) if k not in ("date", "station")]
    chemistry = index(records("deq2017_chemistry.csv"))
    temp = rdb(DATA / "mattamuskeet_mean.rdb", "_00010_00003")
    original = index([dict(row, station=row["station_id"], date=row["sample_date"])
                      for row in records("proxy_station_days_strict.csv")
                      if row["split"] == "holdout" and row["complete_case"] == "True"])
    result = []
    # Keep all evaluation rows, including those without composition, and all DEQ
    # composition records. Never mix the two chlorophyll sampling protocols.
    for key in sorted(algae.keys() | original.keys(), key=lambda x: (x[1], x[0])):
        station, day = key
        lab = original.get(key)
        bio = algae.get(key, {})
        row = dict(station_id=station, sample_date=day.isoformat(),
                   sample_day_usgs_mean_c=temp.get(key),
                   deq_photic_chla_ug_l=chemistry.get(key, {}).get("photic_zone_chla_ug_l"),
                   deq_station=bio.get("station"),
                   **{k: bio.get(k) for k in columns},
                   holdout_chla_ug_l=None, prior_day_mean_c=None, prior_day_ph=None,
                   rain7_mm=None, score=None, score_with_max_rain=None, outcome=None)
        if lab:
            features = {k: float(lab[k]) for k in ("water_temp_c", "ph", "rain7_mm")}
            score = evaluate(features)["score"]
            if score != int(lab["bfci_score"]):
                raise ValueError(f"Score mismatch at {key}")
            high = float(lab["chlorophyll_median_ug_l"]) > THRESHOLD
            flag = score >= BFCI_THRESHOLD
            row.update(holdout_chla_ug_l=float(lab["chlorophyll_median_ug_l"]),
                       prior_day_mean_c=features["water_temp_c"], prior_day_ph=features["ph"],
                       rain7_mm=features["rain7_mm"], score=score,
                       score_with_max_rain=evaluate(dict(features, rain7_mm=40))["score"],
                       outcome=("hit" if flag else "miss") if high else
                               ("false alarm" if flag else "correct negative"))
        result.append(row)
    return result


def write(rows, stream):
    writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)


if __name__ == "__main__":
    rows = compare()
    with OUTPUT.open("w", newline="", encoding="utf-8") as f:
        write(rows, f)
    cohort = [r for r in rows if r["outcome"]]
    missed = [r for r in cohort if r["outcome"] == "miss"]
    print(len(cohort), "observations on", len({r["sample_date"] for r in cohort}), "dates")
    print("Misses with matching composition:", sum(bool(r["deq_station"]) for r in missed), "/", len(missed))
    print("Scores for misses at maximum rain contribution:", [r["score_with_max_rain"] for r in missed])
