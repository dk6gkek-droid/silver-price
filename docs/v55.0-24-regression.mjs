import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {readImpact,impactHTML} from "../functions/_lib/fx-impact-v5514.js";
import {validImpact,storedImpact,persistImpact,METALS24} from "../functions/_lib/impact-store-v5524.js";
import {runMonitor,analysisCheck} from "../scripts/monitor-market-v5511.mjs";
import {DAY,windowDates} from "../functions/_lib/multi-asset-v526.js";
const now=Date.parse("2026-12-29T06:00:00Z"),at=new Date(now).toISOString();
const rows=Array.from({length:1826},(_,i)=>({day:new Date(now-(1826-i)*DAY).toISOString().slice(0,10),avg_price:50+i/10}));
const metal=symbol=>({symbol,rows,fetchedAt:at});
const fx={rows:rows.map(({day},i)=>({date:day,rate:1250+i%9,base:"USD",quote:"KRW"})),fetchedAt:at};
const sqlite=new DatabaseSync(":memory:"),jobs=[];
let rawReads=0,down=false;
const db={prepare(sql){
 if(sql.includes("impact_v5524")){
  const stmt=sqlite.prepare(sql);
  return {first:()=>stmt.get(),run:()=>stmt.run(),bind:(...args)=>({run:()=>stmt.run(Object.fromEntries(args.map((v,i)=>["?"+(i+1),v])))})};
 }
 rawReads++;
 if(down)throw Error("fixture down");
 return {bind:key=>({first:()=>({payload:JSON.stringify(key.startsWith("fx-")?fx:metal(key.slice(8,11)))})})};
}};
const c={env:{COPPER_DB:db,GOLD_API_KEY:"fixture",MULTI_ASSET_RELEASE_MODE:"live",MULTI_ASSET_HISTORY_SYMBOLS:"XPT,XAU,XPD"},request:new Request("https://silver-today.com/wall-street-indicators"),waitUntil:p=>jobs.push(p)};
globalThis.caches={default:{match:async k=>!down&&k.url.endsWith("raw-XAG-v547")?Response.json(metal("XAG")):undefined,put:async()=>{}}};
globalThis.fetch=async()=>{throw Error("provider access")};
const groups=await readImpact(c,now);
assert.ok(validImpact({at:now,groups},now));
await Promise.all(jobs);
const saved=await storedImpact(db,now);
assert.deepEqual(saved?.groups,groups);
const before=rawReads;
down=true;
assert.deepEqual(await readImpact(c,now+60000),groups);
assert.equal(rawReads,before);
assert.equal(await readImpact({...c,request:new Request("https://test.silver-price.pages.dev/")},now),null);
assert.equal((await readImpact({...c,env:{...c.env,MULTI_ASSET_RELEASE_MODE:"off"}},now))[0].rows.length,1);
const fallback=await readImpact(c,now+DAY);
assert.match(impactHTML(fallback),/data-impact-fallback/);
assert.equal(fallback[0].to,groups[0].to);
assert.equal(impactHTML(await readImpact(c,now+2*DAY+1)),"");
for(const change of [r=>r.id="XAU",r=>r.fxAt="invalid",r=>r.metalAt=new Date(now-8*DAY).toISOString(),r=>r.totalPct++,r=>r.period.observations=2,r=>r.period.actualTo="2026-02-30",r=>r.period.complete=false,r=>r.period.maxGap=15]){
 const copy=structuredClone(saved);change(copy.groups[0].rows[0]);
 assert.equal(validImpact(copy,now),false);
}
assert.equal(validImpact(saved,now-1),false);
persistImpact(c,{...saved,at:now+1000});persistImpact(c,saved);await Promise.all(jobs);
assert.equal((await storedImpact(db,now+1000)).at,now+1000);
sqlite.exec("UPDATE impact_v5524 SET payload='invalid'");
assert.equal(await storedImpact(db,now+1000),null);
sqlite.close();
const html="마지막 공통 관측일 금은비 "+impactHTML(groups);
assert.equal(analysisCheck("indicators",html,now).status,"ok");
assert.equal(analysisCheck("indicators",html.replace("2026-12-28<","2026-12-27<"),now).code,"impact_date_lag");
assert.equal(analysisCheck("indicators","마지막 공통 관측일 금은비 "+impactHTML(fallback),now).code,"last_good_snapshot");
const calls=[];
const report=await runMonitor({clock:()=>now,analysis:true,fetcher:async(u,o)=>{
 calls.push(u);
 if(u.endsWith("release-info.json"))return Response.json({mode:"live"});
 if(u.includes("/api/longterm"))return Response.json({generatedAt:at,metrics:{20:{period:{actualTo:"2026-12-28",observations:5555}}}});
 if(u.endsWith("wall-street-indicators"))return new Response(html,{headers:{"Content-Type":"text/html"}});
 if(u.includes("JPY&days=30"))return new Response("Error 1102 PRIVATE",{status:500});
 if(u.includes("days=")){
  const q=new URL(u).searchParams,days=Number(q.get("days")),{from,to}=windowDates(days,now);
  return Response.json({generatedAt:at,currency:q.get("currency")||"USD",symbol:q.get("symbol"),days,assets:METALS24.map(symbol=>({symbol})),state:"complete",latest:{ratioPct:32},points:[{date:to}],period:{complete:true,requestedFrom:from,requestedTo:to,actualTo:to,observations:days}});
 }
 return new Response(null,{status:429});
}});
assert.equal(calls.length,17);
assert.equal(new Set(calls).size,17);
assert.ok(calls.every(u=>u.startsWith("https://silver-today.com/")));
assert.ok(calls.findIndex(u=>u.includes("days=1826"))<calls.findIndex(u=>u.endsWith("indicators")));
assert.equal(report.results.find(r=>r.resource==="JPY30").code,"cloudflare_1102");
assert.equal(report.results.slice(-9).filter(x=>x.status==="ok").length,8);
assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
assert.equal((await runMonitor({analysis:true,fetcher:async()=>Response.json({mode:"off"})})).results.length,8);
assert.match(readFileSync(".github/workflows/market-health-v5511.yml","utf8"),/monitor-market-v5511.mjs --analysis/);
console.log("V55.0-24 SQLite, source age, isolation, fallback, monitor and 1102 checks passed");
