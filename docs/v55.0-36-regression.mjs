import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {scenario} from "../holding-v5536.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
for(const y of [1,2,3,5,10,30]){
 for(const monthly of [0,10000,1e9]){
  const result=scenario(3000000,2200000,5000,monthly,y);
  assert.equal(result.target,3005000+monthly*12*y);
  assert.equal(result.storage,monthly*12*y);
  assert.ok(Math.abs(2200000*(1+result.annual)**y/result.target-1)<1e-12);
  if(y===1)assert.ok(Math.abs(result.annual-result.growth)<1e-12);
 }
}
assert.equal((scenario(3000000,2200000,0,0,3).annual*100).toFixed(2),"10.89");
assert.equal((scenario(3000000,2200000,0,10000,3).annual*100).toFixed(2),"15.16");
assert.equal(scenario(100,200,0,0,10).annual,0);
assert.equal(scenario(100,112,0,1,1).growth,0);
assert.ok(scenario(100,112,0,1,2).growth>0);
for(const [i,n] of [[0,0],[1,0],[2,-1],[3,-1],[4,0],[4,31],[3,1e9+1],[1,1e12+1],[4,1.5],[0,NaN],[1,Infinity]]){
 const args=[3000000,2200000,0,0,3];args[i]=n;
 assert.equal(scenario(...args),null);
}
const html=read("silver-break-even.html");
assert.match(html,/id="holding"/);
assert.match(read("silver-bar-guide.html"),/href="\/silver-break-even#holding"/);
assert.match(html,/id="quote-remaining"/);
assert.doesNotMatch(read("holding-v5536.js"),/fetch\(|localStorage|sessionStorage|sendBeacon|innerHTML/);
console.log("36: compound recovery, flat fees, input bounds, link and privacy checks passed");
