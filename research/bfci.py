#!/usr/bin/env python3
"""Reproduce missing-data sensitivity of BFCI. No bloom outcome labels are used."""
import csv, math
from pathlib import Path
from collections import Counter
ROOT=Path(__file__).resolve().parent
WEIGHTS=(30,25,15,15,15)
def val(row,k):
    raw=row.get(k)
    return float(raw) if raw not in (None,'') else None
def clamp(x): return max(0,min(1,x))
def lerp(x,x0,x1,y0,y1): return y0+clamp((x-x0)/(x1-x0))*(y1-y0)
def round_js(x): return math.floor(x+0.5)
def temperature(t):
    if t is None: return None
    if t<15: return 0
    if t<20: return lerp(t,15,20,0,.4)
    if t<25: return lerp(t,20,25,.4,.8)
    return lerp(t,25,28,.8,1)
def flow(q,m):
    if q is None or not m: return None
    r=q/m
    return lerp(r,1,2,.5,0) if r>=1 else lerp(r,.5,1,1,.5)
def level(s):
    return 'high' if s>=75 else 'elevated' if s>=55 else 'moderate' if s>=30 else 'low'
def evaluate(row):
    t=temperature(val(row,'water_temp_c'))
    if t is None: return None
    c,d,p=(val(row,k) for k in ('chlorophyll_ug_l','do_pct','ph'))
    proxies=[None if c is None else clamp(c/40),None if d is None else lerp(d,100,140,0,1),None if p is None else lerp(p,8,9,0,1)]
    observed=[p for p in proxies if p is not None]
    a=max(observed) if observed else None
    n,r=val(row,'nitrate_mg_l'),val(row,'rain7_mm')
    factors=(t,a,None if n is None else clamp(n/1.5),None if r is None else clamp(r/40),flow(val(row,'discharge_cfs'),val(row,'median30_cfs')))
    coverage=sum(w for w,x in zip(WEIGHTS,factors) if x is not None)
    lower=sum(w*x for w,x in zip(WEIGHTS,factors) if x is not None)
    upper=lower+100-coverage
    # Algae uses max of three proxies; a missing proxy could exceed the observed max.
    proxy_upper=upper+(25*(1-a) if a is not None and len(observed)<3 else 0)
    return dict(score=round_js((lower/coverage)*100),coverage=coverage,
                lower=round(lower,3),upper=round(upper,3),
                proxy_upper=round(proxy_upper,3),
                factor_ambiguous=level(round_js(lower))!=level(round_js(upper)),
                proxy_ambiguous=level(round_js(lower))!=level(round_js(proxy_upper)))
