/**
 * Bloom-Favorable Conditions Index (BFCI) — NC BloomWatch
 *
 * A transparent, rule-based screening index (0–100). It answers:
 *   "How favorable are current measured conditions for algal bloom growth?"
 * It does NOT detect blooms or toxins. Only lab analysis of a water sample can do that.
 *
 * Each factor is scored 0–1 from a measured value, then weighted. Missing factors are
 * left out and the weights are re-normalized; the share of weight that was available
 * becomes the measurement coverage (not predictive confidence). Thresholds and rationale are documented in README.md
 * and on the site's "How the model works" section — keep all three in sync.
 */

import { missingnessBounds } from "./uncertainty.mjs";

export const FACTORS = {
  temperature: {
    label: "Water temperature",
    weight: 30,
    why: "Many cyanobacteria grow fastest in warm water, generally above about 25 °C.",
  },
  algae: {
    label: "Signs algae are busy",
    weight: 25,
    why: "Chlorophyll fluorescence, oxygen supersaturation and high pH show photosynthesis is intense.",
  },
  nutrients: {
    label: "Nitrate (algae food)",
    weight: 15,
    why: "Nitrogen and phosphorus fuel algal growth; only nitrate is measured continuously at a few sites.",
  },
  rainfall: {
    label: "Rain in the past week",
    weight: 15,
    why: "Rain washes fertilizer, manure and soil-bound phosphorus into waterways.",
  },
  flow: {
    label: "Slow-moving water",
    weight: 15,
    why: "Slow, still water lets algae accumulate instead of being flushed downstream.",
  },
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (x, x0, x1, y0, y1) => y0 + (clamp01((x - x0) / (x1 - x0)) * (y1 - y0));

/** Piecewise temperature score: <15 °C → 0, 20 → 0.4, 25 → 0.8, ≥28 → 1 */
export function scoreTemperature(c) {
  if (!Number.isFinite(c)) return null;
  if (c < 15) return 0;
  if (c < 20) return lerp(c, 15, 20, 0, 0.4);
  if (c < 25) return lerp(c, 20, 25, 0.4, 0.8);
  return lerp(c, 25, 28, 0.8, 1);
}

/**
 * Algal activity: the strongest available signal.
 *  - chlorophyll (µg/L): relative to NC's 40 µg/L chlorophyll-a standard
 *  - dissolved-oxygen saturation: 100% → 0, ≥140% → 1 (daytime supersaturation)
 *  - pH: 8.0 → 0, ≥9.0 → 1 (9.0 is the upper limit of NC's pH standard)
 */
export function scoreAlgae({ chlorophyll, doPct, ph }) {
  const parts = [];
  if (Number.isFinite(chlorophyll) && chlorophyll >= 0) parts.push(clamp01(chlorophyll / 40));
  if (Number.isFinite(doPct) && doPct >= 0) parts.push(lerp(doPct, 100, 140, 0, 1));
  if (Number.isFinite(ph) && ph >= 0 && ph <= 14) parts.push(lerp(ph, 8, 9, 0, 1));
  return parts.length ? Math.max(...parts) : null;
}

/** Nitrate+nitrite as N (mg/L): 0 → 0, ≥1.5 → 1 */
export function scoreNutrients(no3) {
  return !Number.isFinite(no3) || no3 < 0 ? null : clamp01(no3 / 1.5);
}

/** 7-day rainfall (mm): 0 → 0, ≥40 mm → 1 */
export function scoreRainfall(mm) {
  return !Number.isFinite(mm) || mm < 0 ? null : clamp01(mm / 40);
}

/** Discharge relative to its 30-day median: ≥2× → 0, 1× → 0.5, ≤0.5× → 1 */
export function scoreFlow(q, median) {
  if (!Number.isFinite(q) || q < 0 || !Number.isFinite(median) || median <= 0) return null;
  const r = q / median;
  if (r >= 1) return lerp(r, 1, 2, 0.5, 0);
  return lerp(r, 0.5, 1, 1, 0.5);
}

export const LEVELS = [
  { min: 75, key: "high", label: "High", text: "Measured conditions favor algal growth under this index. This does not confirm a bloom or its toxicity." },
  { min: 55, key: "elevated", label: "Elevated", text: "Several things that help algae grow are lining up." },
  { min: 30, key: "moderate", label: "Moderate", text: "A few things that help algae grow are present." },
  { min: 0, key: "low", label: "Low", text: "The measured inputs give a low screening score. Blooms may still be present; this does not establish safe water." },
];

export const levelFor = (score) => LEVELS.find((l) => score >= l.min);

/** Readings older than this are treated as missing (sensor likely offline or seasonal). */
export const MAX_READING_AGE_HOURS = 72;

export const isFresh = (reading, now) => {
  if (!reading?.time) return false;
  const ageHours = (now - new Date(reading.time).getTime()) / 36e5;
  return Number.isFinite(ageHours) && ageHours >= 0 && ageHours <= MAX_READING_AGE_HOURS;
};

/**
 * Pull model inputs out of a site record from latest.json / sample-snapshot.json.
 * `now` is a timestamp (ms) used for the freshness check; sample data pass their own
 * snapshot time so that synthetic values are evaluated consistently.
 */
export function inputsFromSite(site, now = Date.now()) {
  const r = site.readings || {};
  const v = (k) => (r[k] && Number.isFinite(r[k].value) && isFresh(r[k], now) ? r[k].value : null);
  return {
    waterTemp: v("water_temp"),
    chlorophyll: v("chlorophyll"),
    doPct: v("do_pct"),
    ph: v("ph"),
    nitrate: v("nitrate"),
    rain7: site.weather?.rain_7d_mm ?? null,
    discharge: v("discharge"),
    dischargeMedian: site.discharge_median_30d ?? null,
  };
}

/**
 * @returns {null | {score, level, confidence, coverage, factors: Array}}
 * Returns null when water temperature is missing — it is the anchor variable,
 * and without it the index would mostly reflect weather, not the water.
 */
export function computeIndex(inp) {
  const scores = {
    temperature: scoreTemperature(inp.waterTemp),
    algae: scoreAlgae(inp),
    nutrients: scoreNutrients(inp.nitrate),
    rainfall: scoreRainfall(inp.rain7),
    flow: scoreFlow(inp.discharge, inp.dischargeMedian),
  };
  if (scores.temperature == null) return null;

  let wSum = 0, total = 0;
  const totalWeight = Object.values(FACTORS).reduce((a, f) => a + f.weight, 0);
  const factors = Object.entries(FACTORS).map(([key, f]) => {
    const s = scores[key];
    if (s != null) { wSum += f.weight; total += s * f.weight; }
    return { key, ...f, score: s };
  });
  const score = Math.round((total / wSum) * 100);
  const coverage = wSum / totalWeight;
  const confidence = coverage >= 0.75 ? "High" : coverage >= 0.45 ? "Moderate" : "Low";
  // Keep legacy confidence field for compatibility; the UI describes coverage only.
  const result = { score, level: levelFor(score), confidence, coverage, factors };
  // Pass only valid proxy values to bounds; invalid values are equivalent to missing.
  const validProxies = {
    chlorophyll: Number.isFinite(inp.chlorophyll) && inp.chlorophyll >= 0 ? inp.chlorophyll : null,
    doPct: Number.isFinite(inp.doPct) && inp.doPct >= 0 ? inp.doPct : null,
    ph: Number.isFinite(inp.ph) && inp.ph >= 0 && inp.ph <= 14 ? inp.ph : null,
  };
  return { ...result, uncertainty: missingnessBounds(result, validProxies) };
}
