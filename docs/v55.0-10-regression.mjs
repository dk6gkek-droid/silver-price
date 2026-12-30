import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {homeHistoryData,normalizeHomeSnapshot,readHomeHistorySnapshot} from "../functions/_lib/home-history-cache-v5510.js";
import {homeHistory} from "../home-history-v5507.js";
const DAY=86400000,base=Date.parse("2026-12-28T03:00:00Z");
let now=base,passed=0,requests=0;
const clock=()=>now,day=t=>new Date(t).toISOString().slice(0,10);
const rows=Array.from({length:390},(_,i)=>({day:day(base-(390-i)*DAY),avg_price:25+i/100})).filter(r=>![0,6].includes(new Date(r.day).getUTCDay()));
const payload={symbol:"XAG",fetchedAt:new Date(base).toISOString(),rows};
const upstream=async u=>{requests++;const p=new URL(u).searchParams;assert.equal(p.get("symbol"),"XAG");assert.equal(p.get("aggregation"),"avg");assert.equal(+p.get("endTimestamp")-+p.get("startTimestamp")+1,390*86400);assert.equal(day(+p.get("endTimestamp")*1000),day(now-DAY));return Response.json(rows)};
const fixture=async(name,f)=>{await f();passed++;console.log("PASS "+name)};
function database(){
 const sql=new DatabaseSync(":memory:");
 let reads=0,writes=0;
 const db={withSession(){return this},prepare(query){let args=[];return {bind(...a){args=a;return this},async first(){if(/^SELECT/.test(query))reads++;else writes++;return sql.prepare(query).get(...args)||null},async run(){writes++;return {meta:{changes:sql.prepare(query).run(...args).changes}}}}}};
 return {db,sql,stats:()=>({reads,writes})};
}
let cache;
function region(){cache=new Map();globalThis.caches={default:{match:async r=>cache.get(r.url)?.clone(),put:async(r,v)=>cache.set(r.url,v.clone())}}}
function ctx(db,host="silver-today.com"){const jobs=[];return {request:new Request("https://"+host+"/api/home-history-v5510"),env:{COPPER_DB:db,GOLD_API_KEY:"fixture"},jobs,waitUntil(p){jobs.push(p)}}}
const run=(c,fetcher=upstream)=>homeHistoryData(c,{clock,fetcher,pause:async()=>{await new Promise(r=>setTimeout(r,2))}});
await fixture("full history, completed UTC dates, no unverified close or wrong symbol",()=>{
 const d=normalizeHomeSnapshot({...payload,rows:[...rows,{day:day(now),avg_price:999}]},now);
 assert.equal(d.rows.length,rows.length);assert.ok(homeHistory(d.rows,{xagUsd:30,updatedAt:new Date(now).toISOString()},now).metrics[365]);
 for(const r of [{...payload,symbol:"XAU"},{...payload,rows:rows.slice(-40)},{...payload,rows:[...rows,{...rows[0],avg_price:99}]},{...payload,rows:rows.map(x=>({day:x.day,close:x.avg_price}))},{...payload,fetchedAt:new Date(now-8*DAY).toISOString()}])assert.equal(normalizeHomeSnapshot(r,now),null);
});
await fixture("read-only cold SSR, then single 390-day request, shared D1 in empty region",async()=>{
 region();const {db,stats}=database();const c=ctx(db);requests=0;
 assert.equal(await readHomeHistorySnapshot(c,now),null);assert.equal(stats().writes,0);
 const res=await run(c);assert.equal(res.stale,false);assert.equal(requests,1);assert.equal(res.snapshot.rows.length,rows.length);
 region();const before=stats().writes;assert.deepEqual(await readHomeHistorySnapshot(ctx(db),now),res.snapshot);assert.equal(stats().writes,before);
 const again=await run(ctx(db));assert.deepEqual(again.snapshot,res.snapshot);assert.equal(requests,1);
});
await fixture("concurrent cold calls across contexts share atomic lease",async()=>{
 region();const {db}=database();requests=0;
 const fetcher=async u=>{await new Promise(r=>setTimeout(r,6));return upstream(u)};
 const results=await Promise.all(Array.from({length:5},()=>run(ctx(db),fetcher)));
 assert.equal(requests,1);assert.ok(results.every(r=>r.snapshot?.rows.length===rows.length));
});
await fixture("fresh legacy seed is migrated without upstream; no partial seed",async()=>{
 region();const {db}=database();requests=0;
 cache.set("https://silver-today.com/__edgecache/raw-XAG-8500-v36",Response.json(payload));
 const c=ctx(db),r=await run(c);assert.equal(r.snapshot.rows.length,rows.length);await Promise.all(c.jobs);assert.equal(requests,0);
 region();assert.ok(await readHomeHistorySnapshot(ctx(db),now));
});
await fixture("stale data returned immediately; failure cooldown preserves D1; next attempt short",async()=>{
 region();const {db}=database();await run(ctx(db));now+=DAY;region();requests=0;
 const bad=async()=>{requests++;return Response.json(rows.slice(-20))};
 const c=ctx(db),d=await run(c,bad);assert.equal(d.stale,true);await Promise.all(c.jobs);assert.equal(requests,1);
 const c2=ctx(db);assert.equal((await run(c2,bad)).snapshot.rows.length,normalizeHomeSnapshot(payload,now).rows.length);await Promise.all(c2.jobs);assert.equal(requests,1);
 now+=301000;const c3=ctx(db);await run(c3,bad);await Promise.all(c3.jobs);assert.equal(requests,2);now=base;
});
await fixture("new response may not erase previously verified overlapping dates",async()=>{
 region();const {db}=database();await run(ctx(db));now+=DAY;const c=ctx(db);
 const changed=rows.filter((_,i)=>i!==100);await run(c,async()=>Response.json(changed));await Promise.all(c.jobs);
 assert.equal((await readHomeHistorySnapshot(c,now)).fetchedAt,payload.fetchedAt);now=base;
});
await fixture("preview and absent database cannot call provider or create D1 rows",async()=>{
 region();const {db,stats}=database();requests=0;
 assert.equal((await run(ctx(db,"test.silver-price.pages.dev"))).snapshot,null);
 assert.equal((await run(ctx(null))).snapshot,null);assert.equal(requests,0);assert.equal(stats().writes,0);
});
await fixture("expired or incomplete observations are not exposed even if cached",async()=>{
 region();const {db}=database();await run(ctx(db));now+=8*DAY;
 assert.equal(await readHomeHistorySnapshot(ctx(db),now),null);now=base;
});
await fixture("integration links dedicated endpoint, array API preserved, no public SQL",()=>{
 const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.match(file("app-v31.js"),/history:"\/api\/home-history-v5510"/);
 assert.match(file("index.html"),/app-v31.js\?v=55361/);
 assert.match(file("functions/_middleware.js"),/readHomeHistorySnapshot\(context\)/);
 assert.match(file("functions/api/history.js"),/RAW_DAYS = 8500/);
 assert.match(file("functions/api/home-history-v5510.js"),/Response.json\(snapshot.rows/);
 assert.match(file("functions/api/home-history-v5510.js"),/noindex, nofollow/);
});
console.log(passed+" checks passed (SQLite, synthetic upstream, no deployment).");
