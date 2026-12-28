import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initialComparison,rememberComparison,summaryFor} from "../functions/_lib/comparison-initial-v5519.js";
import {sharedMetal} from "../functions/_lib/metal-cache-v531.js";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const now=Date.now(),day=n=>new Date(now-n*86400000).toISOString().slice(0,10);
const d={state:"complete",currency:"KRW",days:365,generatedAt:new Date(now).toISOString(),requestedTo:day(1),
 period:{complete:true,actualFrom:day(365),actualTo:day(1)},assets:["XAG","XAU","XPT","XPD"].map(symbol=>({symbol,stats:{returnPct:12,mddPct:-4}}))};
let n=0;
function check(value){assert.ok(value);n++}
check(summaryFor(d,"KRW",now).includes("은 12.00% / -4.00%"));
check(summaryFor({...d,currency:"JPY"},"JPY",now).includes("銀 12.00%"));
for(const patch of [{days:30},{state:"partial"},{assets:[]},{fxSaved:true},{statuses:[{saved:true}]},{requestedTo:day(2)},{period:{...d.period,actualTo:day(6)}},{generatedAt:new Date(now-900000).toISOString()}])check(summaryFor({...d,...patch},"KRW",now)===null);
const saved=new Map();let write;
globalThis.caches={default:{put:async(k,v)=>saved.set(k.url,v),match:async k=>saved.get(k.url)?.clone()}};
const c={request:new Request("https://silver-today.com/api/metal-comparison-v535"),waitUntil(p){write=p}};
rememberComparison(c,d);await write;
let result="";
const rw={on(sel,hook){assert.equal(sel,"#mc-initial");hook.element({removeAttribute(){},setInnerContent(s){result=s}})}};
await initialComparison(rw,c,"JPY");check(!result);
await initialComparison(rw,c,"KRW");check(result.includes("KRW"));
let calls=0;
const db={prepare(){return {bind(){return {first:async()=>++calls===1?{payload:'{"v":1}',due:0,lock_until:now+2000}:{payload:'{"v":2}',due:now+5000}}}}}};
const fresh=await sharedMetal(db,"history-XAU",86400000,a=>a.v>0,()=>assert.fail("no provider call"),()=>now,()=>"",async()=>{});
check(fresh.v===2&&calls===2);
for(const p of ["data-sources.html","gangnam-vs-gold-silver.html","functions/_lib/gold-silver-ratio-v5513.js"])check(file(p).includes('class="table-wrap table-wide"')&&!file(p).includes('class="table-wide"'));
check(!file("gangnam-vs-gold-silver.html").includes("adsbygoogle.js"));
check(file("index.html").includes("비교하는 방법")&&!file("index.html").includes("현재 시세는 최대 1시간"));
console.log(n+" V55.0-18~20 checks passed");
