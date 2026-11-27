#!/usr/bin/env python3
"""
Fetch a North Carolina water-quality snapshot for NC BloomWatch.

Sources
  * USGS Water Data APIs (OGC API - Features), https://api.waterdata.usgs.gov/ogcapi/v0
      - latest-continuous : most recent sensor value for each time series
      - daily             : daily statistics used for 60-day trend charts
      - monitoring-locations : site names
  * Open-Meteo forecast API (past days + forecast), https://open-meteo.com  (CC BY 4.0)

Output
  data/latest.json  -- consumed by the website. The site computes the risk index
  itself (assets/js/model.js) so there is exactly one implementation of the model.

Rules this script follows
  * Never fabricate values. Anything that fails is recorded in `errors` and left out.
  * Every reading keeps its timestamp, unit, USGS approval status and qualifiers.
  * Only the Python standard library is used, so the GitHub Action needs no installs.

Usage
  python3 scripts/fetch_data.py                 # writes data/latest.json
  USGS_API_KEY=xxxx python3 scripts/fetch_data.py   # recommended: higher rate limit
"""
from __future__ import annotations

import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

USGS_BASE = os.environ.get("USGS_BASE", "https://api.waterdata.usgs.gov/ogcapi/v0")
OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
API_KEY = os.environ.get("USGS_API_KEY", "").strip()
STATE_NAME = "North Carolina"
# Generous NC bounding box (lon/lat). Used only as a sanity filter on coordinates.
NC_BBOX = (-84.40, 33.75, -75.40, 36.65)
MAX_TREND_SITES = int(os.environ.get("MAX_TREND_SITES", "40"))
OUT = Path(__file__).resolve().parent.parent / "data" / "latest.json"

# key -> (USGS parameter code(s), keyword that must appear in the USGS parameter name).
# The keyword check guards against a code meaning something other than we assume;
# if the name does not match, the reading is kept under `other` and NOT used by the model.
PARAMETERS = {
    "water_temp":  (["00010"], "temperature"),
    "discharge":   (["00060"], "discharge"),
    "do_mgl":      (["00300"], "oxygen"),
    "do_pct":      (["00301"], "oxygen"),
    "ph":          (["00400"], "ph"),
    "chlorophyll": (["32316", "32318"], "chlorophyll"),
    "phycocyanin": (["32319", "32321"], "phycocyanin"),
    "nitrate":     (["99133"], "nitr"),
}

errors: list[str] = []
# Circuit breaker: after this many consecutive failures to one host, stop calling it
# so an outage fails fast instead of retrying hundreds of requests.
MAX_CONSECUTIVE_FAILURES = 4
_failures: dict[str, int] = {}


def log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def http_json(url: str, body: dict | None = None, content_type: str = "application/json",
              retries: int = 3) -> dict | list | None:
    host = urllib.parse.urlsplit(url).netloc
    if _failures.get(host, 0) >= MAX_CONSECUTIVE_FAILURES:
        return None
    result = _http_json(url, body, content_type, retries)
    if result is None:
        _failures[host] = _failures.get(host, 0) + 1
        if _failures[host] == MAX_CONSECUTIVE_FAILURES:
            errors.append(f"{host}: {MAX_CONSECUTIVE_FAILURES} consecutive failures; skipped remaining requests to this host.")
    else:
        _failures[host] = 0
    return result


def _http_json(url: str, body: dict | None, content_type: str, retries: int) -> dict | list | None:
    headers = {"Accept": "application/json", "User-Agent": "nc-bloomwatch (GitHub Pages education project)"}
    if API_KEY and "waterdata.usgs.gov" in url:
        headers["X-Api-Key"] = API_KEY
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = content_type
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            if e.code == 429:
                errors.append(f"Rate limited (HTTP 429) by {urllib.parse.urlsplit(url).netloc}; "
                              "set USGS_API_KEY for higher limits.")
                return None
            if e.code >= 500 and attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
                continue
            errors.append(f"HTTP {e.code} for {url[:160]}")
            return None
        except Exception as e:  # network errors, timeouts, bad JSON
            if attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
                continue
            errors.append(f"{type(e).__name__} for {url[:160]}: {e}")
            return None
    return None


def usgs_items(collection: str, params: dict, max_pages: int = 20) -> list[dict]:
    """GET all pages of an OGC API collection query."""
    q = {"f": "json", "limit": "10000", **params}
    url = f"{USGS_BASE}/collections/{collection}/items?{urllib.parse.urlencode(q)}"
    feats: list[dict] = []
    for _ in range(max_pages):
        page = http_json(url)
        if not page:
            break
        feats.extend(page.get("features", []))
        nxt = next((l["href"] for l in page.get("links", []) if l.get("rel") == "next"), None)
        if not nxt:
            break
        url = nxt
    return feats


def in_nc_bbox(lon: float, lat: float) -> bool:
    return NC_BBOX[0] <= lon <= NC_BBOX[2] and NC_BBOX[1] <= lat <= NC_BBOX[3]


def parameter_names(codes: list[str]) -> dict[str, str]:
    names = {}
    for code in codes:
        page = http_json(f"{USGS_BASE}/collections/parameter-codes/items/{code}?f=json")
        if page and isinstance(page, dict):
            p = page.get("properties", {})
            names[code] = p.get("parameter_name") or p.get("parameter_description") or ""
    return names


def site_names(ids: list[str]) -> dict[str, dict]:
    """Look up site names with CQL2 'in' queries, 100 ids at a time."""
    out: dict[str, dict] = {}
    for i in range(0, len(ids), 100):
        chunk = ids[i:i + 100]
        body = {"op": "in", "args": [{"property": "id"}, chunk]}
        page = http_json(f"{USGS_BASE}/collections/monitoring-locations/items?f=json&limit=1000",
                         body=body, content_type="application/query-cql-json")
        for f in (page or {}).get("features", []):
            p = f.get("properties", {})
            out[f.get("id") or p.get("id")] = {
                "name": p.get("monitoring_location_name"),
                "county": p.get("county_name"),
                "site_type": p.get("site_type"),
                "huc": p.get("hydrologic_unit_code"),
            }
    return out


def daily_series(site_id: str, code: str, days: int = 60) -> list[list]:
    feats = usgs_items("daily", {
        "monitoring_location_id": site_id,
        "parameter_code": code,
        "statistic_id": "00003",  # daily mean
        "time": f"P{days}D",
        "skipGeometry": "true",
    }, max_pages=2)
    rows = []
    for f in feats:
        p = f.get("properties", {})
        try:
            rows.append([p["time"][:10], float(p["value"]), p.get("approval_status")])
        except (KeyError, TypeError, ValueError):
            continue
    rows.sort(key=lambda r: r[0])
    return rows


def weather_for(sites: list[dict]) -> None:
    """Attach Open-Meteo rainfall (past 14 days) and air temperature to each site, 50 per request."""
    for i in range(0, len(sites), 50):
        chunk = sites[i:i + 50]
        q = {
            "latitude": ",".join(f"{s['lat']:.4f}" for s in chunk),
            "longitude": ",".join(f"{s['lon']:.4f}" for s in chunk),
            "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min",
            "past_days": "14", "forecast_days": "3",
            "timezone": "America/New_York", "precipitation_unit": "mm",
        }
        res = http_json(f"{OPEN_METEO}?{urllib.parse.urlencode(q)}")
        if res is None:
            continue
        res = res if isinstance(res, list) else [res]
        today = datetime.now(timezone.utc).astimezone().date().isoformat()
        for s, w in zip(chunk, res):
            d = w.get("daily", {})
            dates = d.get("time", [])
            rain = d.get("precipitation_sum", [])
            tmax = d.get("temperature_2m_max", [])
            daily = [{"date": dt, "rain_mm": r, "air_tmax_c": t, "forecast": dt > today}
                     for dt, r, t in zip(dates, rain, tmax)]
            past = [x for x in daily if not x["forecast"]]
            last7 = [x["rain_mm"] for x in past[-7:] if x["rain_mm"] is not None]
            s["weather"] = {
                "source": "Open-Meteo (modelled/reanalysis weather, not a rain gauge)",
                "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "rain_7d_mm": round(sum(last7), 1) if len(last7) == 7 else None,
                "daily": daily,
            }


def main() -> int:
    started = datetime.now(timezone.utc)
    all_codes = sorted({c for codes, _ in PARAMETERS.values() for c in codes})
    names = parameter_names(all_codes)
    if len(names) < len(all_codes):
        errors.append("Some USGS parameter names could not be looked up; those codes were used as documented without a name check.")

    sites: dict[str, dict] = {}
    for key, (codes, keyword) in PARAMETERS.items():
        for code in codes:
            feats = usgs_items("latest-continuous", {"state_name": STATE_NAME, "parameter_code": code})
            log(f"{code}: {len(feats)} time series")
            for f in feats:
                p = f.get("properties", {})
                sid = p.get("monitoring_location_id")
                geom = f.get("geometry") or {}
                coords = geom.get("coordinates") or [None, None]
                if not sid or coords[0] is None:
                    continue
                lon, lat = float(coords[0]), float(coords[1])
                if not in_nc_bbox(lon, lat):
                    continue
                try:
                    value = float(p.get("value"))
                except (TypeError, ValueError):
                    continue
                pname = names.get(code, "")
                # If the name lookup itself failed, trust the documented code mapping
                # (noted in `errors`); if a name was returned and doesn't match, don't use it.
                verified = keyword in pname.lower() if pname else True
                slot = key if verified else f"other_{code}"
                site = sites.setdefault(sid, {"id": sid, "lat": lat, "lon": lon, "readings": {}})
                prev = site["readings"].get(slot)
                if prev and prev["time"] >= p.get("time", ""):
                    continue  # keep the newest of multiple sensors/depths
                site["readings"][slot] = {
                    "value": value,
                    "unit": p.get("unit_of_measure"),
                    "time": p.get("time"),
                    "parameter_code": code,
                    "parameter_name": pname or None,
                    "approval_status": p.get("approval_status"),
                    "qualifier": p.get("qualifier"),
                    "statistic_id": p.get("statistic_id"),
                }

    # Keep sites that measure something relevant to blooms (not discharge-only gages).
    relevant = {k for k in PARAMETERS if k != "discharge"}
    site_list = [s for s in sites.values() if relevant & set(s["readings"])]
    log(f"{len(site_list)} NC sites with bloom-relevant sensors")

    meta = site_names([s["id"] for s in site_list])
    for s in site_list:
        m = meta.get(s["id"], {})
        s["name"] = m.get("name") or s["id"]
        s["county"] = m.get("county")
        s["site_type"] = m.get("site_type")
        s["url"] = f"https://waterdata.usgs.gov/monitoring-location/{s['id'].split('-', 1)[-1]}/"

    # Trends for the richest sites (most bloom-relevant readings first).
    site_list.sort(key=lambda s: -len(relevant & set(s["readings"])))
    for s in site_list[:MAX_TREND_SITES]:
        s["trends"] = {"water_temp": daily_series(s["id"], "00010")}
        if "discharge" in s["readings"]:
            flow = daily_series(s["id"], "00060")
            s["trends"]["discharge"] = flow
            last30 = [v for _, v, _ in flow[-30:]]
            if len(last30) >= 20:
                s["discharge_median_30d"] = statistics.median(last30)

    weather_for(site_list)

    snapshot = {
        "mode": "live" if site_list else "unavailable",
        "generated_at": started.isoformat(timespec="seconds"),
        "state": STATE_NAME,
        "notes": [
            "USGS provisional data are subject to revision (approval_status 'Provisional').",
            "Chlorophyll from in-situ fluorescence sensors is an estimate, not a laboratory chlorophyll-a result.",
            "No value in this file is a confirmed bloom or toxin detection.",
        ],
        "sources": [
            {"name": "USGS Water Data APIs (latest-continuous, daily, monitoring-locations)",
             "url": "https://api.waterdata.usgs.gov/"},
            {"name": "Open-Meteo Forecast API (CC BY 4.0)", "url": "https://open-meteo.com/"},
        ],
        "errors": errors[:50],
        "sites": site_list,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(snapshot, separators=(",", ":")))
    log(f"Wrote {OUT} ({len(site_list)} sites, {len(errors)} errors)")
    # Do not fail the deploy when upstream APIs are down: the site will show the
    # 'unavailable' state and fall back to clearly labelled sample data.
    return 0


if __name__ == "__main__":
    sys.exit(main())
