import { transcribe, aminoAcid, simulatePID, odometryStep, trialStats } from "./logic.mjs";
const NAMES = { F: "phenylalanine", L: "leucine", S: "serine", Y: "tyrosine", C: "cysteine", W: "tryptophan", P: "proline", H: "histidine", Q: "glutamine", R: "arginine", I: "isoleucine", M: "methionine (start)", T: "threonine", N: "asparagine", K: "lysine", V: "valine", A: "alanine", D: "aspartic acid", E: "glutamic acid", G: "glycine" };
const $ = (s, r = document) => r.querySelector(s);

document.querySelectorAll("fieldset.q").forEach((q) => {
  q.addEventListener("change", (e) => {
    const right = q.dataset.a === e.target.value, fb = $(".fb", q);
    fb.className = "fb " + (right ? "ok" : "no");
    fb.textContent = (right ? "Correct. " : "Not quite. ") + q.dataset.why;
  });
});
document.querySelectorAll("[data-print]").forEach((b) => b.addEventListener("click", () => window.print()));

const dna = $("#codon");
if (dna) {
  const show = () => {
    const s = dna.value.toUpperCase().replace(/\s/g, "");
    if (!/^[ACGT]{3}$/.test(s)) { $("#dna-out").textContent = "Type three letters using A, C, G or T."; return; }
    const m = transcribe(s), a = aminoAcid(m);
    $("#dna-out").textContent = `mRNA ${m} → ${a === "*" ? "stop signal" : NAMES[a]}` +
      (s === "CTC" ? " (normal hemoglobin)" : s === "CAC" ? " (sickle hemoglobin)" : "");
  };
  dna.addEventListener("input", show); show();
}
const temp = $("#temp");
if (temp) {
  const show = () => {
    const t = +temp.value;
    $("#temp-out").textContent = `${t} °C: ` + (t < 20 ? "molecules move slowly, so few meet the enzyme." :
      t <= 40 ? "near the best range for most human enzymes." :
      t < 55 ? "the enzyme starts losing its shape." : "mostly denatured. The substrate no longer fits.");
  };
  temp.addEventListener("input", show); show();
}

if ($("#kp")) {
  const show = () => {
    const g = Object.fromEntries(["kp", "ki", "kd"].map((k) => [k, +$("#" + k).value]));
    for (const k in g) $(`#${k}-v`).textContent = g[k];
    const r = simulatePID(g), X = (t) => 50 + t * 135, Y = (x) => 230 - x * 5.2;
    $("#sim-line").setAttribute("points", r.path.map((p) => `${X(p.t).toFixed(1)},${Math.max(5, Math.min(245, Y(p.x))).toFixed(1)}`).join(" "));
    $("#sim-out").textContent = `Overshoot ${r.overshoot.toFixed(1)} in. Final error ${r.finalError.toFixed(1)} in. ` +
      (r.settle === null ? "It has not settled within half an inch by 4 seconds." : `Settled in ${r.settle.toFixed(1)} s.`);
  };
  ["kp", "ki", "kd"].forEach((k) => $("#" + k).addEventListener("input", show)); show();
  const odo = () => {
    const [t, d, h] = ["turns", "diam", "head"].map((i) => parseFloat($("#" + i).value));
    if (![t, d, h].every(Number.isFinite)) { $("#odo-out").textContent = "Fill in all three numbers."; return; }
    const r = odometryStep({ x: 0, y: 0 }, t, d, h);
    $("#odo-out").textContent = `Distance ${r.distance.toFixed(2)} in. New position: x ${r.x.toFixed(2)}, y ${r.y.toFixed(2)}.`;
  };
  ["turns", "diam", "head"].forEach((i) => $("#" + i).addEventListener("input", odo)); odo();
  $("#calc").addEventListener("click", () => {
    const target = parseFloat($("#target").value);
    const parts = $("#trials").value.split(/[\s,]+/).filter(Boolean), v = parts.map(Number);
    if (!Number.isFinite(target) || !v.length || v.some((n) => !Number.isFinite(n))) {
      $("#stats").textContent = "Enter a target and your measured distances as numbers, separated by commas."; return;
    }
    const s = trialStats(target, v);
    $("#stats").textContent = `${s.n} trials. Average stop ${s.mean.toFixed(2)}. Average miss ${s.meanAbsError.toFixed(2)}. ` +
      `Lean ${s.bias >= 0 ? "+" : ""}${s.bias.toFixed(2)} (plus means too far). ` +
      (s.sd === null ? "Add more trials to measure consistency." : `Spread (SD) ${s.sd.toFixed(2)}.`) + (s.n < 10 ? " Aim for at least 10 trials." : "");
  });
}
