// Pure functions, tested in tests/learn.test.mjs. No page code here.

const BASES = "UCAG";
const AMINO = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
/** DNA template strand (read 3' to 5') -> mRNA. */
export const transcribe = (dna) =>
  [...dna.toUpperCase()].map((b) => ({ A: "U", T: "A", C: "G", G: "C" })[b] ?? "?").join("");
/** mRNA codon -> one-letter amino acid; "*" means stop, null means not a codon. */
export function aminoAcid(codon) {
  const [a, b, c] = [...codon].map((x) => BASES.indexOf(x));
  return codon.length === 3 && a >= 0 && b >= 0 && c >= 0 ? AMINO[a * 16 + b * 4 + c] : null;
}

/** Simplified 1-D robot: motor power pushes, friction slows. Teaching model, not a real drivetrain. */
export function simulatePID({ kp, ki, kd, target = 24, dt = 0.02, time = 4 }) {
  let x = 0, v = 0, sum = 0, last = target;
  const path = [{ t: 0, x: 0 }];
  for (let i = 1; i <= Math.round(time / dt); i++) {
    const err = target - x;
    sum += err * dt;
    const power = Math.max(-100, Math.min(100, kp * err + ki * sum + kd * ((err - last) / dt)));
    last = err;
    v += (power * 3 - v * 5) * dt;
    x += v * dt;
    path.push({ t: i * dt, x });
  }
  const peak = Math.max(...path.map((p) => p.x));
  let settle = null;
  for (let i = path.length - 1; i >= 0 && Math.abs(path[i].x - target) <= 0.5; i--) settle = path[i].t;
  return { path, overshoot: Math.max(0, peak - target), finalError: Math.abs(target - x) < 0.05 ? 0 : target - x, settle };
}

/** Straight-line odometry: wheel turns -> distance -> new position. Heading 0 = +y, clockwise positive. */
export function odometryStep({ x, y }, turns, wheelDiameter, headingDeg) {
  const d = turns * Math.PI * wheelDiameter, r = (headingDeg * Math.PI) / 180;
  return { x: x + d * Math.sin(r), y: y + d * Math.cos(r), distance: d };
}

/** Summary of measured stopping distances. Needs 2+ trials for spread. */
export function trialStats(target, values) {
  const n = values.length;
  if (!n) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
  return {
    n, mean, sd, bias: mean - target,
    meanAbsError: values.reduce((a, b) => a + Math.abs(b - target), 0) / n,
    range: Math.max(...values) - Math.min(...values),
  };
}
