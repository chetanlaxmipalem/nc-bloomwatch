import test from "node:test";
import assert from "node:assert/strict";
import { missingnessBounds } from "../assets/js/uncertainty.mjs";
const keys = ["temperature","algae","nutrients","rainfall","flow"];
const weights = [30,25,15,15,15];
const result = scores => ({factors:keys.map((key,i)=>({key,weight:weights[i],score:scores[i]}))});
test("no score returns no bounds",()=>assert.equal(missingnessBounds(null,{}),null));
test("all factors and all proxies known gives point interval",()=>{
 const r=missingnessBounds(result([.5,.4,.3,.2,.1]),{chlorophyll:16,doPct:100,ph:8});
 assert.equal(r.lower,r.upper);assert.equal(r.categoryUncertain,false);
});
test("Hyco illustrative Dec 16: 30/60 normalizes to 50; bounds 30–70",()=>{
 const r=missingnessBounds(result([0,null,null,1,1]),{});
 assert.equal(r.lower,30);assert.equal(r.upper,70);assert.equal(r.categoryUncertain,true);
});
test("pH-only algae factor leaves additional 25 points unknown",()=>{
 const r=missingnessBounds(result([0,0,null,1,0]),{ph:7});
 assert.equal(r.lower,15);assert.equal(r.factorOnlyUpper,30);assert.equal(r.upper,55);
});
test("observed maximum algae score cannot be increased by another proxy",()=>{
 const r=missingnessBounds(result([0,1,0,0,0]),{ph:9});
 assert.equal(r.lower,25);assert.equal(r.upper,25);
});
test("bounds use exact thresholds after same rounding as computeIndex",()=>{
 const r=missingnessBounds(result([0,0,0,.99,.99]),{ph:7,doPct:100,chlorophyll:0});
 assert.equal(r.roundedLow,30);assert.equal(r.lowestLevel,"moderate");
});
