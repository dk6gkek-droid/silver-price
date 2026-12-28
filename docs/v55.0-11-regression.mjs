import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runMonitor,quoteCheck,historyCheck,copperCheck,homeCheck,summary} from "../scripts/monitor-market-v5511.mjs";
const H=3600000,D=24*H,now=Date.parse("2026-12-28T04:00:00Z"),iso=t=>new Date(t).toISOString(),day=t=>iso(t).slice(0,10);
const current={xagUsd:30,usdKrw:1300,updatedAt:iso(now-H),fetchedAt:iso(now-H),fxDate:day(now-D),snapshotStatus:"cached"};
const quote=s=>({symbol:s,nativeCurrency:"USD",nativeUnit:"troy oz",priceUsd:1000,updatedAt:current.updatedAt,fx:{usdKrw:1300,date:current.fxDate},krw:{perDon:1000*1300/31.1034768*3.75},dataStatus:{quote:"cached",quoteFetchedAt:current.fetchedAt,fx:"cached"}});
const rows=Array.from({length:390},(_,i)=>({day:day(now-(390-i)*D),avg_price:25+i/100})).filter(r=>![0,6].includes(new Date(r.day).getUTCDay()));
const headers=new Headers({"X-Silver-History-Last-Date":rows.at(-1).day,"X-Silver-Cache-Age":"3600","X-Silver-Cache-State":"fresh"});
const copper='<section id="cu-market-state" data-version="v529r9" data-spot="ok" data-history="ok" data-rows="22" data-krw="yes"></section>';
const html=["change1d","change1w","change1m","change1y"].map(id=>'<span id="'+id+'">+1.00%</span>').join("")+'<div id="homeHistoryChart"><svg></svg></div>';
let count=0;
async function test(n,f){await f();count++;console.log("PASS "+n)}
await test("valid silver and three precious metal conversions",()=>{assert.equal(quoteCheck("XAG",current,now).status,"ok");for(const s of ["XAU","XPT","XPD"])assert.equal(quoteCheck(s,quote(s),now).status,"ok")});
await test("separate cache and market observation age; weekend warning is not outage",()=>{const q=quoteCheck("XAG",{...current,updatedAt:iso(now-50*H)},now);assert.equal(q.status,"warning");assert.equal(q.quoteAgeHours,50);assert.equal(q.cacheAgeHours,1);assert.equal(quoteCheck("XAG",{...current,updatedAt:iso(now-97*H)},now).status,"error")});
await test("saved fallback, missing FX, invalid units or wrong symbol",()=>{assert.equal(quoteCheck("XAG",{...current,snapshotStatus:"saved"},now).code,"saved_fallback");assert.equal(quoteCheck("XAG",{...current,usdKrw:null},now).code,"fx_unavailable");assert.equal(quoteCheck("XAU",{...quote("XAU"),krw:{perDon:1}},now).code,"conversion_invalid");assert.equal(quoteCheck("XPD",quote("XPT"),now).code,"quote_schema");assert.equal(quoteCheck("XAU",{...quote("XAU"),nativeUnit:"lb"},now).code,"quote_schema")});
await test("freshness, future timestamp and invalid calendar",()=>{assert.equal(quoteCheck("XAG",{...current,updatedAt:iso(now+H)},now).status,"error");assert.equal(quoteCheck("XAG",{...current,fxDate:"2026-02-30"},now).status,"error");assert.equal(quoteCheck("XAG",{...current,fetchedAt:iso(now-3*H)},now).code,"cache_age")});
await test("history complete and metadata truthful",()=>{assert.equal(historyCheck(rows,headers,now).status,"ok");assert.equal(historyCheck(rows.slice(-20),headers,now).code,"history_coverage");const h=new Headers(headers);h.set("X-Silver-History-Last-Date","2026-01-01");assert.equal(historyCheck(rows,h,now).code,"history_metadata");h.set("X-Silver-History-Last-Date",rows.at(-1).day);h.set("X-Silver-Cache-State","stale");assert.equal(historyCheck(rows,h,now).status,"warning");h.delete("X-Silver-Cache-Age");assert.equal(historyCheck(rows,h,now).status,"error")});
await test("copper marker distinguishes missing data, quota and DB issue",()=>{assert.equal(copperCheck(copper).status,"ok");assert.equal(copperCheck(copper.replace('data-rows="22"','data-rows="0"')).code,"data_incomplete");assert.equal(copperCheck(copper.replace('data-spot="ok"','data-spot="rate_limited"')).status,"warning");assert.equal(copperCheck(copper.replace('data-spot="ok"','data-spot="db_unavailable"')).status,"error");assert.equal(copperCheck(copper.replace('v529r9','v529r9-static')).code,"render_missing")});
await test("home SSR markup and placeholders",()=>{assert.equal(homeCheck(html).status,"ok");assert.equal(homeCheck(html.replace("+1.00%","자료 없음")).status,"warning");assert.equal(homeCheck(html.replace("<svg></svg>","")).status,"warning");assert.equal(homeCheck(html.replace('id="change1y"','id="other"')).status,"error")});
const responseHtml=s=>new Response(s,{headers:{"Content-Type":"text/html"}});
function fixture(mode="live",bad=null){const calls=[];let active=0,max=0;return {calls,get max(){return max},fetcher:async(u,opts)=>{
 assert.equal(new URL(u).origin,"https://silver-today.com");assert.equal(opts.redirect,"manual");calls.push(u);active++;max=Math.max(active,max);try{
 await new Promise(r=>setTimeout(r,2));
 const p=new URL(u);if(p.pathname===bad)return new Response("PRIVATE PROVIDER BODY",{status:502});
 if(p.pathname==="/release-info.json")return Response.json({mode});
 if(p.pathname==="/api/current")return Response.json(current);
 if(p.pathname==="/api/home-history-v5510")return Response.json(rows,{headers});
 if(p.pathname==="/api/market-quote-v526")return Response.json(quote(p.searchParams.get("symbol")));
 if(p.pathname==="/copper-price")return responseHtml(copper);
 if(p.pathname==="/")return responseHtml(html);
 throw Error("unexpected");
 }finally{active--}
}}}
await test("live monitor 8 fixed requests, at most two concurrent, no direct provider calls",async()=>{const f=fixture(),r=await runMonitor({fetcher:f.fetcher,clock:()=>now});assert.equal(r.status,"ok");assert.equal(r.results.length,8);assert.equal(f.calls.length,8);assert.ok(f.max<=2);assert.equal(new Set(f.calls).size,f.calls.length)});
await test("release off intentionally avoids four gated metals",async()=>{const f=fixture("off"),r=await runMonitor({fetcher:f.fetcher,clock:()=>now});assert.equal(r.status,"warning");assert.equal(f.calls.length,4);assert.equal(r.results.filter(x=>x.code==="not_checked_release_gate").length,4)});
await test("error body never exposed and no retries",async()=>{const f=fixture("live","/api/current"),r=await runMonitor({fetcher:f.fetcher,clock:()=>now});assert.equal(r.status,"error");assert.equal(r.results.find(x=>x.resource==="XAG").code,"http_502");assert.doesNotMatch(JSON.stringify(r)+summary(r),/PRIVATE PROVIDER BODY/);assert.equal(f.calls.filter(x=>x.includes("/api/current")).length,1)});
await test("copper 404 distinct from data outage; 429 does not retry",async()=>{const f=fixture(),r=await runMonitor({clock:()=>now,fetcher:async(u,o)=>u.endsWith("/copper-price")?new Response(null,{status:404}):u.includes("/api/current")?new Response(null,{status:429}):f.fetcher(u,o)});assert.equal(r.status,"warning");assert.equal(r.results.find(x=>x.resource==="HG").code,"not_public_or_missing");assert.equal(r.results.find(x=>x.resource==="XAG").code,"rate_limited")});
await test("workflow hourly, least privilege, no credentials, not in public manifest",()=>{const f=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");const y=f(".github/workflows/market-health-v5511.yml");assert.match(y,/17 \* \* \* \*/);assert.match(y,/permissions:\s+contents: read/);assert.match(y,/persist-credentials: false/);assert.doesNotMatch(y,/secrets\.|pull_request_target|contents: write/);assert.doesNotMatch(f("scripts/public-files.json"),/monitor-market|\.github/);assert.match(f("functions/_lib/private-path-v5508.js"),/startsWith\("\."\)/)});
console.log(count+" checks passed (synthetic HTTP responses, no live API requests).");
