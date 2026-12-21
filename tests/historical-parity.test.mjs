import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeIndex } from "../assets/js/model.js";
test("actual JavaScript model agrees with every strict lab-pilot station-day score", () => {
  const rows=JSON.parse(readFileSync(new URL("../research/data/bfci_parity.json",import.meta.url)));
  assert.equal(rows.length,51);
  for (const row of rows) {
    const result=computeIndex(row.inputs);
    assert.equal(result?.score ?? null,row.expected_score,`${row.station} ${row.date}`);
    assert.equal(result?.coverage ?? null,row.coverage);
  }
});
