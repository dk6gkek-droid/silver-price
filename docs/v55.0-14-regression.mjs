import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateImpact,impactHTML,readImpact,WINDOWS} from "../functions/_lib/fx-impact-v5514.js";
import {windowDates} from "../functions/_lib/multi-asset-v526.js";
const D=86400000,now=Date.parse("2026-12-28T10:00:00Z"),fetchedAt=new Date(now).toISOString();
const days=Array.from({length:1900},(_,i)=>new Date(now-(1900-i)*D).toISOString().slice(0,10)).filter(d=>![0,6].includes(new Date(d).getUTCDay()));
const raw=(symbol,fn=(i)=>100+i/10,dates=days,at=fetchedAt)=>({symbol,fetchedAt:at,rows:dates.map((day,i)=>({day,avg_price:fn(i)}))});
const fx=(fn=i=>1500-i/10,dates=days,at=fetchedAt)=>({fetchedAt:at,rows:dates.map((date,i)=>({base:"USD",quote:"KRW",date,rate:fn(i)}))});
const m=raw("XAG"),r=fx();
const calc=(metals={XAG:[m]},rates=[r],ids=["XAG"])=>calculateImpact({metals,fx:rates,ids,now});
const all=calc();let n=0;
async function test(name,fn){await fn();console.log("PASS "+name);n++}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
await test("all four windows use exact endpoints and correct additive cross term",()=>{
 assert.deepEqual(all.map(g=>g.days),WINDOWS);
 for(const g of all){const a=g.rows[0],p=a.period,first=m.rows.find(x=>x.day===p.actualFrom).avg_price,last=m.rows.find(x=>x.day===p.actualTo).avg_price,fx1=r.rows.find(x=>x.date===p.actualFrom).rate,fx2=r.rows.find(x=>x.date===p.actualTo).rate;
 near(a.usdReturnPct,(last/first-1)*100);near(a.fxReturnPct,(fx2/fx1-1)*100);near(a.interactionPct,a.usdReturnPct*a.fxReturnPct/100);near(a.totalPct,(last*fx2/(first*fx1)-1)*100);near(a.totalPct,a.usdReturnPct+a.fxReturnPct+a.interactionPct);
 assert.ok(p.complete);assert.ok(p.actualTo<"2026-12-28");}
});
await test("zero movement and opposing +/- effects",()=>{
 const constant=calc({XAG:[raw("XAG",()=>100)]},[fx(()=>1300)])[0].rows[0];near(constant.totalPct,0);near(constant.interactionPct,0);
 const d=days.filter(x=>x>=windowDates(30,now).from),a=calc({XAG:[raw("XAG",i=>i===0?100:110,d)]},[fx(i=>i===0?1000:950,d)])[0].rows[0];near(a.usdReturnPct,10);near(a.fxReturnPct,-5);near(a.interactionPct,-.5);near(a.totalPct,4.5);
});
await test("missing FX is excluded; no imputation",()=>{
 const date=days.at(-3),a=calc({XAG:[m]},[fx(undefined,days.filter(x=>x!==date))])[0].rows[0];
 assert.equal(a.period.observations,all[0].rows[0].period.observations-1);assert.equal(a.unmatchedFx,1);
});
await test("large gap, insufficient coverage and stale cache hide values",()=>{
 const cut=days.filter(d=>d<"2026-12-04"||d>"2026-12-20");assert.equal(calc({XAG:[m]},[fx(undefined,cut)])[0].rows[0].period,null);
 const old=new Date(now-8*D).toISOString();assert.equal(calc({XAG:[raw("XAG",undefined,days,old)]})[0].rows[0].period,null);
 assert.equal(calc({XAG:[m]},[fx(undefined,days,old)])[0].rows[0].period,null);
 assert.equal(calc({XAG:[raw("XAG",undefined,days.slice(-100))]})[2].rows[0].period,null);
 assert.equal(impactHTML(calc({},[])),"");
});
await test("bad currency, close-only, conflicting and wrong symbol records rejected",()=>{
 const badFx=structuredClone(r);badFx.rows.at(-1).quote="JPY";assert.equal(calc({XAG:[m]},[badFx])[0].rows[0].period,null);
 const bad=structuredClone(m);bad.rows.at(-1).close=bad.rows.at(-1).avg_price;delete bad.rows.at(-1).avg_price;
 assert.equal(calc({XAG:[bad]})[0].rows[0].period,null);
 const conflict=structuredClone(m);conflict.rows.push({...conflict.rows.at(-1),avg_price:1});assert.equal(calc({XAG:[conflict]})[0].rows[0].period,null);
 assert.equal(calc({XAG:[raw("XAU")]})[0].rows[0].period,null);
});
await test("metal independence, no extrapolation, newer endpoint wins",()=>{
 const short=raw("XPT",undefined,days.slice(-50)),old=raw("XAG",undefined,days.slice(0,-2));
 const g=calc({XAG:[old,m],XPT:[short]},[r],["XAG","XAU","XPT","XPD","HG"]);
 assert.equal(g[0].rows.length,4);assert.equal(g[0].rows[0].period.actualTo,days.at(-1));assert.equal(g[0].rows[1].period,null);assert.ok(g[0].rows[2].period);assert.equal(g[2].rows[2].period,null);
 const html=impactHTML(g);assert.match(html,/검증된 기간 자료 없음/);assert.match(html,/순위를 제공하지 않습니다/);assert.match(html,/교차효과/);assert.match(html,/Frankfurter/);assert.match(html,/자료 수집 시각/);assert.doesNotMatch(html,/NaN|Infinity/);
});
await test("canonical read only with release guard and fixed keys",async()=>{
 let selects=[],keys=[],upstream=0;
 globalThis.fetch=async()=>{upstream++;throw Error("unexpected")};
 globalThis.caches={default:{match:async req=>{keys.push(req.url);return req.url.endsWith("raw-XAG-v547")?Response.json({...m,symbol:undefined}):undefined},put:()=>{throw Error("write")}}};
 const db={prepare(sql){assert.match(sql,/^SELECT payload FROM /);selects.push(sql);return{bind(key){keys.push(key);return{first:async()=>({payload:JSON.stringify(key.startsWith("fx-history-")?r:key==="history-XAU"?raw("XAU"):null)})}}}}};
 const a=await readImpact({request:new Request("https://silver-today.com/wall-street-indicators"),env:{COPPER_DB:db}},now);
 assert.equal(a[0].rows.length,1);assert.ok(a[0].rows[0].period);assert.equal(selects.length,2);assert.equal(upstream,0);
 const b=await readImpact({request:new Request("https://silver-today.com/wall-street-indicators"),env:{COPPER_DB:db,GOLD_API_KEY:"fake",MULTI_ASSET_RELEASE_MODE:"live",MULTI_ASSET_HISTORY_SYMBOLS:"XAU,XPT,XPD"}},now);
 assert.equal(b[0].rows.length,4);assert.ok(b[0].rows[1].period);assert.ok(keys.includes("history-XPT-365"));
 const count=keys.length;assert.equal(await readImpact({request:new Request("https://test.silver-price.pages.dev/wall-street-indicators"),env:{COPPER_DB:db}},now),null);assert.equal(keys.length,count);assert.equal(upstream,0);
});
await test("missing stores safely return no HTML",async()=>{globalThis.caches={default:{match:async()=>{throw Error("cache")}}};const d=await readImpact({request:new Request("https://silver-today.com/"),env:{}},now);assert.equal(impactHTML(d),"")});
await test("SSR integration, navigation and static fallback",()=>{
 const f=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");assert.match(f("functions/_middleware.js"),/if\(kind==="ratio"\).*readImpact\(context\)/);
 assert.equal((f("wall-street-indicators.html").match(/id="fxImpactLive"/g)||[]).length,1);
 assert.match(f("wall-street-indicators.html"),/4\.5% 상승/);assert.match(f("wall-street-indicators.html"),/검증된 저장 분석을 제공할 수 없습니다/);
 assert.match(f("index.html"),/wall-street-indicators#fx-impact/);assert.match(f("data-sources.html"),/id="fx-impact-method"/);
 assert.doesNotMatch(f("functions/_lib/fx-impact-v5514.js"),/\bfetch\(|\.put\(|\.run\(/);
});
console.log(n+" checks passed (synthetic data only)");
