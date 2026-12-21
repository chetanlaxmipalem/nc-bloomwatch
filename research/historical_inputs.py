#!/usr/bin/env python3
"""Parse approved USGS daily statistics and Open-Meteo precipitation."""
import csv
import json
import math
from pathlib import Path
from datetime import date, timedelta
from collections import Counter

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'
STATIONS = {'0208458892': (35.5058333333333, -76.2538888888889),
            '0208458893': (35.5063888888889, -76.1838888888889)}
# Verified NCDEQ Water Quality Portal coordinates (NAD83) for these station IDs.
DEQ_COORDS = {'0208458892': (35.505828, -76.253778),
              '0208458893': (35.506500, -76.183972)}
RADIUS_KM = 5.0
BFCI_CUTOFF = 55
TEMP_BASELINE = 25.0

def distance_km(a, b):
    p1, l1, p2, l2 = map(math.radians, (*a, *b))
    h = math.sin((p2-p1)/2)**2 + math.cos(p1)*math.cos(p2)*math.sin((l2-l1)/2)**2
    return 6371.0088 * 2 * math.asin(math.sqrt(min(1, h)))

def closest_station(lat, lon):
    km, site = min((distance_km((lat, lon), xy), s) for s, xy in STATIONS.items())
    return (site if km <= RADIUS_KM else None), km

def checked_coordinates(lat, lon, allow_correction=False):
    # Only repair a positive eastern longitude if reversing the sign puts this
    # named lake's record within 100 metres of exactly one NCDEQ station.
    if allow_correction and lon > 0:
        matches = [s for s, xy in DEQ_COORDS.items()
                   if distance_km((lat, -lon), xy) <= 0.1]
        if len(matches) == 1:
            return lat, -lon, True
    return lat, lon, False

def rdb(path, suffix):
    result = {}
    header = None
    for line in path.read_text().splitlines():
        cells = line.split('\t')
        if not line or line.startswith('#'): continue
        if cells[0] == 'agency_cd':
            header = cells
            continue
        if cells[0] != 'USGS': continue
        row = dict(zip(header, cells))
        col = next((x for x in header if x.endswith(suffix)), None)
        if col and row.get(col) and row.get(col+'_cd') == 'A':
            v = float(row[col])
            if math.isfinite(v):
                key = (row['site_no'], date.fromisoformat(row['datetime']))
                if key in result: raise ValueError(f'Duplicate daily value: {key}')
                result[key] = v
    return result

def rainfall(path):
    result = {}
    values = json.loads(path.read_text())
    if len(values) != len(STATIONS): raise ValueError('Rain station count mismatch')
    # Use requested-coordinate order; grid coordinates can differ from station coordinates.
    for station, x in zip(STATIONS, values):
        if distance_km(STATIONS[station], (x['latitude'], x['longitude'])) > 15:
            raise ValueError('Unexpected rain grid location')
        if x['daily_units']['precipitation_sum'] != 'mm': raise ValueError('Rain units')
        for day, amount in zip(x['daily']['time'], x['daily']['precipitation_sum'], strict=True):
            if amount is not None and math.isfinite(amount) and amount >= 0:
                result[(station, date.fromisoformat(day))] = amount
    return result

def antecedent_rain(rain, station, observed):
    # Exclude event day, require all seven preceding calendar dates.
    vals = [rain.get((station, observed-timedelta(days=i))) for i in range(1,8)]
    return sum(vals) if all(v is not None for v in vals) else None

