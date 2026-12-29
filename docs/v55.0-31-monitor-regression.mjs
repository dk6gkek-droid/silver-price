import assert from "node:assert/strict";
import {readRatio,ratioHTML} from "../functions/_lib/gold-silver-ratio-v5513.js";
import {readImpact,impactHTML} from "../functions/_lib/fx-impact-v5514.js";
import {onRequestGet} from "../functions/api/metal-comparison-v535.js";
import {analysisCheck,runMonitor} from "../scripts/monitor-market-v5511.mjs";
const now=Date.now(),day=86400000,at=new Date(now).toISOString();
const rows=Array.from({length:390},(_,i)=>({day:new Date(now-(390-i)*day).toISOString().slice(0,10),avg_price:20+i/10}));
const fx={fetchedAt:at,rows:rows.map(({day})=>({date:day,rate:1300,base:"USD",quote:"KRW"}))};
let silver={symbol:"XAG",rows,fetchedAt:at},upstream=0;
const db={prepare(sql){
 assert.ok(sql.startsWith("SELECT"));
 return {first:()=>null,bind:key=>({first:()=>{
  const data=key==="XAG"?silver:key.startsWith("fx-history")?fx:{symbol:key.slice(8,11),rows,fetchedAt:at};
  return {payload:JSON.stringify(data),due:now+day};
 }})};
}};
const c={request:new Request("https://silver-today.com/wall-street-indicators"),
 env:{COPPER_DB:db,GOLD_API_KEY:"fixture",MULTI_ASSET_RELEASE_MODE:"live",MULTI_ASSET_HISTORY_SYMBOLS:"XAU,XPT,XPD"}};
globalThis.caches={default:{match:async k=>k.url.includes("lock-XAG")?new Response("locked"):undefined}};
globalThis.fetch=async()=>{upstream++;throw Error("unexpected")};
const ratio=await readRatio(c,null,now),impact=impactHTML(await readImpact(c,now));
assert.equal(ratio.ranges[1].observations,365);
assert.equal(ratio.ranges[5],null);
assert.match(impact,/최근 30일 원화 가격 변화/);
const html=ratioHTML(ratio,true,now)+impact;
assert.equal(analysisCheck("indicators",html,now).code,"partial_impact");
assert.equal(analysisCheck("indicators",impact,now).code,"missing_ratio");
assert.equal(analysisCheck("indicators",ratioHTML(ratio),now).code,"missing_impact");
const compare=async days=>(await onRequestGet({...c,request:new Request("https://silver-today.com/api/metal-comparison-v535?currency=KRW&days="+days)})).json();
const d=await compare(365);
assert.equal(d.state,"complete");
assert.equal(analysisCheck("KRW365",d,Date.now()).code,"saved_source");
assert.equal((await compare(1826)).state,"unavailable");
silver={...silver,symbol:"XAU"};
assert.equal(await readRatio(c,null,now),null);
assert.equal(analysisCheck("KRW365",await compare(365),Date.now()).code,"missing_XAG");
assert.equal(upstream,0);
for(const recovered of [true,false]){
 let count=0;
 const report=await runMonitor({analysis:true,clock:()=>now,fetcher:async url=>{
  if(url.endsWith("release-info.json"))return Response.json({mode:"live"});
  if(url.endsWith("indicators"))return new Response(++count===2&&recovered?html:impact,{headers:{"Content-Type":"text/html"}});
  return new Response(null,{status:429});
 }});
 assert.equal(count,2);
 assert.equal(report.status,recovered?"warning":"error");
 assert.equal(report.results.find(r=>r.resource==="indicators").code,recovered?"missing_ratio_then_partial_impact":"missing_ratio");
}
console.log("Cold region, shared fallback, invalid source, retry and persistent failure passed");
