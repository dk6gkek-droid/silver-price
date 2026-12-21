import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {normalizeHistory,requestedDates,buildAnalysis,validAnalysis} from "../functions/_lib/longterm-quality-v547.js";
import {readSnapshot,saveSnapshot,readPremium,validCurrent,validPremium} from "../functions/_lib/silver-snapshot-v547.js";
import {onRequestGet as current} from "../functions/api/current.js";
import {onRequestGet as premium} from "../functions/api/premium.js";
import {onRequestGet as longterm} from "../functions/api/longterm.js";
import {build,onRequest} from "../functions/_middleware.js";

const DAY=86400000,now=Date.now(),iso=t=>new Date(t).toISOString(),day=t=>iso(t).slice(0,10),{from,to}=requestedDates(now);
let checks=0;
const test=(label,fn)=>{fn();checks++;console.log("PASS "+label)};
async function asyncTest(label,fn){await fn();checks++;console.log("PASS "+label)}
function fixture(mult=1){
 const out=[];
 for(let t=Date.parse(from),i=0;t<=Date.parse(to);t+=DAY,i++){
  const w=new Date(t).getUTCDay();if(w===0||w===6)continue;
  out.push({day:day(t),avg_price:mult*(50+i/300+10*Math.sin(i/100))});
 }
 return out;
}
const sr=fixture(1),gr=fixture(50),sn=normalizeHistory(sr,from,to),gn=normalizeHistory(gr,from,to),good=buildAnalysis(sn,gn,now);
test("5/10/20-year and 3 cycle data validated",()=>{assert(validAnalysis(good,now));assert(good.cycles.every(c=>c.period.complete));assert(good.metrics[20].period.observations>4000)});
test("all returns match chart endpoints and start dates",()=>{for(const y of [5,10,20]){const m=good.metrics[y],a=good.seriesByYears[y];assert.equal(a[0].date,m.period.actualFrom);assert.equal(a.at(-1).date,m.period.actualTo);assert(Math.abs(a.at(-1).silverIndex-100-m.silverReturn)<1e-7)}});
test("20 observations cannot be published as 20 years",()=>assert.throws(()=>buildAnalysis(normalizeHistory(sr.slice(-20),from,to),gn,now)));
test("long internal gap rejected",()=>assert.throws(()=>buildAnalysis(normalizeHistory(sr.filter((_,i)=>i<1000||i>1100),from,to),gn,now)));
test("0/negative/malformed/date errors rejected",()=>{for(const row of [{day:to,avg_price:0},{day:to,avg_price:-1},{day:"bad",avg_price:1},{day:to,avg_price:"oops"},{day:to,close:33}])assert.throws(()=>normalizeHistory([...sr,row],from,to))});
test("duplicate identical row collapses; conflict fails",()=>{assert.equal(normalizeHistory([...sr,sr[0]],from,to).rows.length,sn.rows.length);assert.throws(()=>normalizeHistory([...sr,{...sr[0],avg_price:999}],from,to))});
test("nonmatching date sets rejected",()=>assert.throws(()=>buildAnalysis(sn,normalizeHistory(gr.filter((_,i)=>i%2),from,to),now)));
test("incomplete 2004 cycle does not invent stats",()=>{const d=buildAnalysis(normalizeHistory(sr.filter(r=>r.day>="2006-07-01"),from,to),gn,now);assert.equal(d.cycles[0].silver,null);assert(validAnalysis(d,now))});
test("legacy and expired final result rejected",()=>{assert(!validAnalysis({...good,version:"v36"},now));assert(!validAnalysis(good,now+15*DAY))});
test("bad MDD, series and mismatched date rejected",()=>{for(const mutate of [d=>d.metrics[20].silverMdd.value=-100,d=>d.seriesByYears[20][0].goldIndex=99,d=>d.metrics[5].period.actualTo="2000-01-01",d=>d.metrics[10].silverReturn+=1]){const d=structuredClone(good);mutate(d);assert(!validAnalysis(d,now))}});

function database(){
 const sqlite=new DatabaseSync(":memory:");let reads=0,writes=0;
 const db={withSession(mode){assert.equal(mode,"first-primary");return this},prepare(sql){
  let args=[];const stmt=()=>sqlite.prepare(sql),params=()=>Object.fromEntries(args.map((v,i)=>["?"+(i+1),v]));
  return {bind(...a){args=a;return this},async first(){reads++;const s=stmt();return args.length?s.get(params())??null:s.get()??null},async run(){writes++;const s=stmt();return args.length?s.run(params()):s.run()},async all(){reads++;const s=stmt();return {results:args.length?s.all(params()):s.all()}}};
 }};
 return {sqlite,db,counts:()=>({reads,writes})};
}
const region=()=>{const m=new Map();return {async match(k){return m.get(k.url)?.clone()},async put(k,r){m.set(k.url,r.clone())}}};
globalThis.caches={default:region()};
const store=database(),context=(path="/api/current",db=store.db,host="silver-today.com")=>({request:new Request("https://"+host+path),env:{COPPER_DB:db,GOLD_API_KEY:"fixture-only"},waitUntil(p){p.catch(()=>{})}});
const quote={xagUsd:40,usdKrw:1400,updatedAt:iso(now-60000),fetchedAt:iso(now-30000),fxDate:day(now-DAY),source:{silver:"Gold API",fx:"Frankfurter"}};
const bank={mode:"actual",quoteAt:iso(now-60000),fetchedAt:iso(now-30000),theoretical1kg:1000,customerBuy:1309,customerSell:930,premiumPct:30.9,roundTripGapPct:(1-930/1309)*100};
await asyncTest("read-only empty store: no DDL or API calls",async()=>{const before=store.counts();assert.equal(await readSnapshot(context(),"current"),null);assert.equal(store.counts().writes,before.writes)});
await asyncTest("lazy D1 creation and cold-region retrieval",async()=>{assert(await saveSnapshot(context(),"current",quote));caches.default=region();assert.deepEqual(await readSnapshot(context(),"current"),quote)});
await asyncTest("stale/invalid FX and out-of-order response rejected",async()=>{assert(!validCurrent({...quote,fxDate:day(now-8*DAY)},now));assert(!await saveSnapshot(context(),"current",{...quote,xagUsd:0}));assert(await saveSnapshot(context(),"current",{...quote,xagUsd:1,updatedAt:iso(now-DAY),fetchedAt:iso(now)}));caches.default=region();assert.equal((await readSnapshot(context(),"current")).xagUsd,40)});
await asyncTest("preview never writes production database",async()=>{const before=store.counts();await saveSnapshot(context("/api/current",store.db,"preview.silver-price.pages.dev"),"current",{...quote,xagUsd:80});assert.equal(store.counts().writes,before.writes);assert.equal((await readSnapshot(context(),"current")).xagUsd,40)});
await asyncTest("D1 failure falls back to valid edge",async()=>{await saveSnapshot(context(),"current",quote);const bad={prepare(){throw Error("db offline")}};assert.equal((await readSnapshot(context("/api/current",bad),"current")).xagUsd,40)});
await asyncTest("actual bank quote preferred to estimate and invalid values rejected",async()=>{assert(validPremium(bank,now));assert(await saveSnapshot(context(),"premium-actual",bank));const e={...bank,mode:"estimate",fxDate:quote.fxDate,termsValidThrough:"2027-06-20"};assert(await saveSnapshot(context(),"premium-estimate",e));assert(!validPremium({...e,fxDate:null},now));assert(!validPremium({...bank,customerSell:1500},now));caches.default=region();assert.equal((await readPremium(context())).mode,"actual")});
await asyncTest("old analysis rejected; validated data shared across edge regions",async()=>{assert(!await saveSnapshot(context(),"longterm",{...good,version:"v36"}));assert(await saveSnapshot(context(),"longterm",good));caches.default=region();assert(validAnalysis(await readSnapshot(context(),"longterm"),now))});
await asyncTest("later incomplete cycle cannot overwrite valid D1 result",async()=>{const d=buildAnalysis(normalizeHistory(sr.filter(r=>r.day>="2006-07-01"),from,to),gn,now+1000);await saveSnapshot(context(),"longterm",d,now+1000);caches.default=region();assert((await readSnapshot(context(),"longterm",now+1000)).cycles[0].period.complete)});
await asyncTest("current cached API is served without external connection",async()=>{const old=globalThis.fetch;globalThis.fetch=()=>{throw Error("unexpected provider request")};try{const r=await current(context());assert(r.ok);assert.equal((await r.json()).snapshotStatus,"cached")}finally{globalThis.fetch=old}});
await asyncTest("current failed provider keeps original saved timestamps",async()=>{const freshDb=database().db;caches.default=region();const older={...quote,updatedAt:iso(now-3*3600000),fetchedAt:iso(now-2*3600000)};await saveSnapshot(context("/api/current",freshDb),"current",older);const old=globalThis.fetch;globalThis.fetch=async()=>new Response("",{status:502});try{const r=await current(context("/api/current",freshDb));const d=await r.json();assert.equal(d.snapshotStatus,"saved");assert.equal(d.updatedAt,older.updatedAt);assert.equal(d.fetchedAt,older.fetchedAt)}finally{globalThis.fetch=old}});
await asyncTest("cold API validates source and saves usable quote",async()=>{const db=database().db;caches.default=region();const old=globalThis.fetch;globalThis.fetch=async u=>String(u).includes("gold-api.com")?Response.json({symbol:"XAG",currency:"USD",price:40,updatedAt:quote.updatedAt}):Response.json({base:"USD",quote:"KRW",rate:1400,date:quote.fxDate});try{assert((await current(context("/api/current",db))).ok);caches.default=region();assert(validCurrent(await readSnapshot(context("/api/current",db),"current")))}finally{globalThis.fetch=old}});
await asyncTest("bank cached API remains available on connection failure",async()=>{caches.default=region();const old=globalThis.fetch;globalThis.fetch=()=>{throw Error("offline")};try{const r=await premium(context("/api/premium"));assert(r.ok);assert.equal((await r.json()).mode,"actual")}finally{globalThis.fetch=old}});
await asyncTest("longterm API cold-region returns validated shared result without upstream",async()=>{caches.default=region();const old=globalThis.fetch;globalThis.fetch=()=>{throw Error("offline")};try{const r=await longterm(context("/api/longterm"));assert(r.ok);assert(validAnalysis(await r.json()))}finally{globalThis.fetch=old}});
await asyncTest("cold longterm only 20 rows gets 502 and no snapshot",async()=>{caches.default=region();const db=database().db,old=globalThis.fetch;globalThis.fetch=async()=>Response.json(sr.slice(-20));try{const r=await longterm(context("/api/longterm",db));assert.equal(r.status,502);assert.equal(await readSnapshot(context("/api/longterm",db),"longterm"),null)}finally{globalThis.fetch=old}});
await asyncTest("cold longterm full rows succeeds and writes D1; region switch no-fetch",async()=>{caches.default=region();const db=database().db,old=globalThis.fetch;let calls=0;globalThis.fetch=async u=>{calls++;return Response.json(String(u).includes("symbol=XAU")?gr:sr)};try{const r=await longterm(context("/api/longterm",db));assert(r.ok);assert(validAnalysis(await r.json()));assert.equal(calls,2);caches.default=region();assert((await longterm(context("/api/longterm",db))).ok);assert.equal(calls,2)}finally{globalThis.fetch=old}});
test("all legacy HTML price kind builders return expected values",()=>{const expected={home:"priceDonHero",kg:"p",don:"p",hundred:"p100",bar:"b100",oz:"unitPrice",fivehundred:"unitPrice",calc:"v"};for(const [kind,id] of Object.entries(expected))assert(/원$/.test(build(kind,quote,bank,good,null).values[id]))});
test("date-aligned analysis HTML and absence under invalid snapshot",()=>{const r=build("risk",null,null,good,null);assert(r.html.riskTable.includes(good.metrics[20].period.actualFrom));assert.equal(build("risk",null,null,{...good,version:"v36"},null).html.riskTable,undefined);assert(build("home",quote,bank,good,null).values.comparePeriod.includes(good.metrics[20].period.actualTo))});
await asyncTest("real middleware: eight core routes read only, correct price and noindex API",async()=>{
 // Test the actual rewrite handlers against a recorder (not a substitute for Cloudflare preview).
 const handlers=[];globalThis.HTMLRewriter=class{on(s,h){handlers.push([s,h]);return this}transform(r){return r}};
 const cases={"/silver-price-1don":"#p","/silver-price-100g":"#p100","/silver-price-1kg":"#p","/silver-calculator":"#v","/silver-bar-guide":"#b100","/silver-risk":"#riskTable","/silver-etf":null,"/wall-street-indicators":null};
 const before=store.counts().writes,old=globalThis.fetch;globalThis.fetch=()=>{throw Error("HTML fetched upstream")};
 try{for(const [path,selector] of Object.entries(cases)){handlers.length=0;caches.default=region();const c=context(path);c.next=async()=>new Response("<main></main>",{headers:{"Content-Type":"text/html"}});const r=await onRequest(c);assert(r.ok);if(selector){const rules=handlers.filter(([s])=>s===selector);assert(rules.length,selector);let content;for(const rule of rules)rule[1].element({setInnerContent(v){content=v},setAttribute(){}});assert(/원|<tr>/.test(content),path+" "+selector+" "+String(content))}}
 assert.equal(store.counts().writes,before);const c=context("/api/current");c.next=async()=>Response.json(quote);assert.equal((await onRequest(c)).headers.get("X-Robots-Tag"),"noindex, nofollow")}finally{globalThis.fetch=old}
});
test("protected ad/robots IDs and page-specific JSON-LD still present",()=>{const ads=readFileSync("ads.txt","utf8").match(/pub-\d+/)[0];for(const p of ["index","silver-price-1don","silver-price-100g","silver-price-1kg","silver-calculator","silver-bar-guide","silver-risk","silver-etf","wall-street-indicators"]){const s=readFileSync(p+".html","utf8");assert(s.includes("ca-"+ads));assert(s.includes("index,follow"));assert(s.includes('rel="canonical"'));assert(s.includes('type="application/ld+json"'))}for(const p of ["privacy","contact","about","terms","disclaimer"])assert(!readFileSync(p+".html","utf8").includes("adsbygoogle.js"))});
console.log("V54.7 PASS "+checks+" checks (synthetic fixtures; no live API or production DB writes)");
