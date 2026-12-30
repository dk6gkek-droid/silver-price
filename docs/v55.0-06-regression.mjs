import assert from "node:assert/strict";
import {onRequest} from "../functions/api/commodity-analysis-v550.js";
import {onRequest as dashboard} from "../functions/commodity-dashboard-v550.js";
const now=Date.parse("2026-12-27T09:00:00Z"),DAY=86400000,at=new Date(now).toISOString(),from="2025-12-27";
const ds=Array.from({length:365},(_,i)=>new Date(Date.parse(from)+i*DAY).toISOString().slice(0,10));
const raw=(symbol,dates=ds,age=0)=>({symbol,fetchedAt:new Date(now-age*DAY).toISOString(),rows:dates.map((day,i)=>({day,avg_price:100+i/10}))});
const fxRows=ds.filter(d=>![0,6].includes(new Date(d).getUTCDay()));
const fx={fetchedAt:at,rows:fxRows.map((date,i)=>({date,base:"USD",quote:"KRW",rate:1300+i/10}))};
const flags={MULTI_ASSET_PREVIEW_ENABLED:"1",COMMODITY_ANALYSIS_PREVIEW_ENABLED:"1",COMMODITY_DASHBOARD_PREVIEW_ENABLED:"1"};
const host="https://qa.silver-price.pages.dev";
const legacy="https://silver-today.com/__edgecache/raw-XAG-8500-v36",recent="https://silver-today.com/__edgecache/raw-XAG-v547";
const {symbol,...noSymbol}=raw("XAG");
let checks=0;
async function run(name,options,verify){
 const {edges={},short=raw("XPT"),long=raw("XPT"),currency="USD",days=365,fxPayload=fx,hostUrl=host,route=onRequest,method="GET"}=options;
 const old={caches:globalThis.caches,fetch:globalThis.fetch,now:Date.now};let reads=[],edgeReads=[],writes=0,network=0;
 try{
  Date.now=()=>now;
  globalThis.fetch=()=>{network++;throw Error("no new upstream")};
  globalThis.caches={default:{match:async req=>{edgeReads.push(req.url);const value=edges[req.url];if(value==="error")throw Error("edge unavailable");return value?Response.json(value):null},put(){writes++;throw Error("no writes")}}};
  const db={withSession(mode){assert.equal(mode,"first-primary");return this},prepare(sql){return {bind(key){reads.push([sql,key]);return {first:async()=>{const v=key.startsWith("fx-")?fxPayload:key==="history-XPT"?long:key==="history-XPT-365"?short:key==="history-XAU"?raw("XAU"):key==="history-XPD"?raw("XPD"):null;return v?{payload:JSON.stringify(v)}:null},run(){writes++;throw Error("no writes")}}}}}};
  const r=await route({request:new Request(hostUrl+(route===dashboard?"/commodity-dashboard-v550":"/api/commodity-analysis-v550")+"?currency="+currency+"&days="+days,{method}),env:{...flags,COPPER_DB:db}});
  const body=route===dashboard?await r.text():await r.json();
  verify(body,r,{reads,edgeReads});assert.equal(writes,0);assert.equal(network,0);assert.ok(reads.every(([q])=>/^SELECT payload FROM metal_(cache_v531|pt_cache_v5321|fx_cache_v5313) WHERE resource=\?1$/.test(q)));
  assert.match(r.headers.get("X-Robots-Tag"),/noindex/);assert.match(r.headers.get("Cache-Control"),/no-store/);
  checks++;console.log("PASS "+name);
 }finally{Date.now=old.now;globalThis.caches=old.caches;globalThis.fetch=old.fetch}
}
const ok=(b,r)=>{assert.equal(r.status,200);assert.equal(b.state,"complete");assert.equal(b.assets.length,4)};
await run("actual V54.7 symbol-less cache contract, legacy absent",{edges:{[recent]:noSymbol}},(b,r,m)=>{ok(b,r);assert.equal(b.cacheSources.XAG,"longterm_v547");assert.deepEqual(m.edgeReads.sort(),[legacy,recent].sort())});
await run("legacy contract remains usable",{edges:{[legacy]:raw("XAG")}},(b,r)=>{ok(b,r);assert.equal(b.cacheSources.XAG,"legacy")});
await run("legacy corrupt, valid v547 chosen",{edges:{[legacy]:{...raw("XAG"),rows:[{day:ds[0],close:42}]},[recent]:noSymbol}},(b,r)=>{ok(b,r);assert.equal(b.cacheSources.XAG,"longterm_v547")});
await run("wrong symbol at v547 key refused",{edges:{[recent]:raw("XAU")}},(b,r)=>{assert.equal(r.status,503);assert.equal(b.ranking,null);assert.equal(b.cacheSources.XAG,null)});
await run("symbol-less legacy still refused",{edges:{[legacy]:noSymbol}},(b,r)=>{assert.equal(r.status,503);assert.equal(b.ranking,null)});
await run("fresh complete legacy wins stale v547",{edges:{[legacy]:raw("XAG"),[recent]:{...noSymbol,fetchedAt:new Date(now-8*DAY).toISOString()}}},(b,r)=>{ok(b,r);assert.equal(b.cacheSources.XAG,"legacy")});
await run("longer coverage wins latest sparse cache",{edges:{[legacy]:raw("XAG",ds,1),[recent]:{...noSymbol,rows:noSymbol.rows.slice(-10)}}},(b,r)=>{ok(b,r);assert.equal(b.cacheSources.XAG,"legacy")});
await run("equal coverage newer v547 chosen",{edges:{[legacy]:raw("XAG",ds,0.1),[recent]:noSymbol}},(b,r)=>{ok(b,r);assert.equal(b.cacheSources.XAG,"longterm_v547")});
await run("cache read error isolated",{edges:{[legacy]:"error",[recent]:noSymbol}},(b,r)=>ok(b,r));
await run("weekday-only FX, no imputation and exact attribution",{edges:{[recent]:noSymbol},currency:"KRW"},(b,r)=>{ok(b,r);assert.equal(b.period.observations,fxRows.length);assert.equal(b.fx.quality.weekendObservations,0);assert.equal(b.statuses[0].quality.unmatchedFx,365-fxRows.length);for(const x of b.assets){const d=x.metrics.fxDecomposition;assert.ok(Math.abs(d.usdReturnPct+d.fxReturnPct+d.interactionPct-d.totalPct)<1e-8)}});
await run("conflicting FX blocks KRW rank",{edges:{[recent]:noSymbol},currency:"KRW",fxPayload:{...fx,rows:[...fx.rows,{...fx.rows[0],rate:999}]}},(b,r)=>{assert.equal(r.status,503);assert.equal(b.ranking,null)});
await run("short platinum cache remains compatible",{edges:{[recent]:noSymbol},long:null},(b,r)=>{ok(b,r);assert.equal(b.cacheSources.XPT,"short_365")});
await run("partial observations never fabricate complete rank",{edges:{[recent]:{...noSymbol,rows:noSymbol.rows.slice(-10)}}},(b,r)=>{assert.equal(r.status,200);assert.equal(b.state,"partial");assert.equal(b.ranking,null);assert.ok(b.assets.every(a=>a.metrics===null))});
await run("SSR dashboard integrates new cache contract",{edges:{[recent]:noSymbol},route:dashboard},(h,r)=>{assert.equal(r.status,200);assert.match(h,/비교 가능/);assert.match(h,/공통 관측일/);assert.doesNotMatch(h,/NaN|Infinity|<script/)});
await run("production stays blocked with no IO",{edges:{[recent]:noSymbol},hostUrl:"https://silver-today.com"},(b,r,m)=>{assert.equal(r.status,404);assert.equal(m.reads.length,0);assert.equal(m.edgeReads.length,0)});
console.log("ALL "+checks+" CHECKS PASSED — source-contract fixtures, not live cache contents");
