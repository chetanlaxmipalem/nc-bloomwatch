/**
 * Optional companion to BloomWatch's existing computeIndex result.
 * No new weights. Bounds describe mathematical score sensitivity, not confidence
 * intervals, probabilities, bloom confirmation, or safety recommendations.
 */
const clamp = x => Math.max(0, Math.min(1, x));
const finite = Number.isFinite;
const level = x => x >= 75 ? "high" : x >= 55 ? "elevated" : x >= 30 ? "moderate" : "low";

export function missingnessBounds(result, inputs) {
  if (!result) return null;
  const factors = result.factors;
  const total = factors.reduce((s, f) => s + f.weight, 0);
  if (!Number.isFinite(total) || total <= 0) throw new Error("Invalid factor weights");
  let lower = 0, upper = 0, factorUpper = 0;
  for (const f of factors) {
    if (!finite(f.weight) || f.weight < 0) throw new Error("Invalid factor weight");
    if (!finite(f.score)) {
      upper += f.weight;
      factorUpper += f.weight;
      continue;
    }
    const measured = clamp(f.score) * f.weight;
    lower += measured;
    factorUpper += measured;
    // The algae factor is the maximum of three signals. A measured pH alone
    // cannot rule out a larger score from missing chlorophyll or DO saturation.
    const algaeProxiesMissing = f.key === "algae"
      && ![inputs.chlorophyll, inputs.doPct, inputs.ph].every(finite);
    upper += algaeProxiesMissing ? f.weight : measured;
  }
  const lo = lower * 100 / total, hi = upper * 100 / total;
  const roundedLow = Math.round(lo), roundedHigh = Math.round(hi);
  return {
    lower: lo,
    upper: hi,
    factorOnlyUpper: factorUpper * 100 / total,
    roundedLow,
    roundedHigh,
    lowestLevel: level(roundedLow),
    highestLevel: level(roundedHigh),
    categoryUncertain: level(roundedLow) !== level(roundedHigh),
    note: "Range under the model's assumptions if missing factors or algae signals vary. Not a bloom probability or safety assessment."
  };
}
