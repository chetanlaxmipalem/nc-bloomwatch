// Run with: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { computeIndex, scoreTemperature, scoreAlgae, scoreFlow, inputsFromSite, levelFor } from "../assets/js/model.js";
import { readFileSync } from "node:fs";

test("temperature scoring anchors", () => {
  assert.equal(scoreTemperature(10), 0);
  assert.equal(scoreTemperature(20), 0.4);
  assert.equal(scoreTemperature(25), 0.8);
  assert.equal(scoreTemperature(30), 1);
  assert.equal(scoreTemperature(null), null);
});

test("algae signal takes the strongest available", () => {
  assert.equal(scoreAlgae({ chlorophyll: 20, doPct: null, ph: null }), 0.5);
  assert.equal(scoreAlgae({ chlorophyll: 4, doPct: 140, ph: 7 }), 1);
  assert.equal(scoreAlgae({}), null);
});

test("flow: low flow scores high, high flow scores low", () => {
  assert.equal(scoreFlow(50, 100), 1);
  assert.equal(scoreFlow(100, 100), 0.5);
  assert.equal(scoreFlow(250, 100), 0);
  assert.equal(scoreFlow(100, null), null);
});

test("no index without water temperature", () => {
  assert.equal(computeIndex({ waterTemp: null, chlorophyll: 80, rain7: 50 }), null);
});

test("missing factors are re-weighted and lower confidence", () => {
  const onlyTemp = computeIndex({ waterTemp: 30 });
  assert.equal(onlyTemp.score, 100);
  assert.equal(onlyTemp.confidence, "Low");
  const full = computeIndex({ waterTemp: 30, chlorophyll: 40, nitrate: 1.5, rain7: 40, discharge: 50, dischargeMedian: 100 });
  assert.equal(full.score, 100);
  assert.equal(full.confidence, "High");
  const cool = computeIndex({ waterTemp: 12, chlorophyll: 2, nitrate: 0.1, rain7: 2, discharge: 300, dischargeMedian: 100 });
  assert.equal(levelFor(cool.score).key, "low");
});

test("stale readings are ignored", () => {
  const now = Date.parse("2026-07-20T18:00:00Z");
  const site = { readings: { water_temp: { value: 30, time: "2026-07-01T00:00:00Z" } } };
  assert.equal(inputsFromSite(site, now).waterTemp, null);
});

test("sample snapshot is clearly labelled and scores", () => {
  const snap = JSON.parse(readFileSync(new URL("../data/sample-snapshot.json", import.meta.url)));
  assert.equal(snap.mode, "sample");
  const now = Date.parse(snap.generated_at);
  for (const s of snap.sites) {
    assert.match(s.id, /^SAMPLE-/);
    assert.ok(computeIndex(inputsFromSite(s, now)), `${s.id} should score`);
  }
});
