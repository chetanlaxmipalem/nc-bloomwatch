import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transcribe, aminoAcid, simulatePID, odometryStep, trialStats } from "../learn/logic.mjs";
import { computeIndex } from "../assets/js/model.js";

test("sickle cell change: CTC gives Glu, CAC gives Val", () => {
  assert.equal(aminoAcid(transcribe("CTC")), "E");
  assert.equal(aminoAcid(transcribe("CAC")), "V");
  assert.equal(aminoAcid("AUG"), "M");
  for (const s of ["UAA", "UAG", "UGA"]) assert.equal(aminoAcid(s), "*");
  assert.equal(aminoAcid("GG"), null);
});
test("PID model: more damping lowers overshoot, zero gain does not move", () => {
  const loose = simulatePID({ kp: 8, ki: 0, kd: 0 }), damped = simulatePID({ kp: 8, ki: 0, kd: 1 });
  assert.ok(loose.overshoot > 1);
  assert.ok(damped.overshoot < loose.overshoot);
  assert.equal(simulatePID({ kp: 0, ki: 0, kd: 0 }).finalError, 24);
});
test("odometry: one turn of a 2 in wheel facing 90 degrees moves +x", () => {
  const r = odometryStep({ x: 0, y: 0 }, 1, 2, 90);
  assert.ok(Math.abs(r.x - 2 * Math.PI) < 1e-9 && Math.abs(r.y) < 1e-9);
});
test("trial stats", () => {
  const s = trialStats(24, [23, 24, 25]);
  assert.equal(s.mean, 24); assert.equal(s.sd, 1); assert.equal(s.bias, 0);
  assert.equal(trialStats(24, []), null);
});
test("journal's worked example matches the live model", () => {
  assert.equal(computeIndex({ waterTemp: 15.2, ph: 7.3, rain7: 22.6 }).score, 13);
});
test("every question on every page has one valid answer", () => {
  for (const p of ["biology", "envirothon"]) {
    const html = readFileSync(new URL(`../learn/${p}.html`, import.meta.url), "utf8");
    const qs = html.match(/<fieldset class="q"[\s\S]*?<\/fieldset>/g);
    assert.ok(qs.length >= 15);
    for (const q of qs) {
      const a = q.match(/data-a="(\d)"/)[1];
      assert.equal((q.match(/type="radio"/g) || []).length, 4);
      assert.ok(q.includes(`value="${a}"`));
    }
  }
});
test("no page repeats an id", () => {
  for (const p of ["index", "biology", "envirothon", "robotics", "research"]) {
    const ids = [...readFileSync(new URL(`../learn/${p}.html`, import.meta.url), "utf8").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, p);
  }
});
