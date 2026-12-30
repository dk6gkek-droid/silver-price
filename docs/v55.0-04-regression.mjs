import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {buildAnalysis,validAnalysis} from "../functions/_lib/longterm-quality-v547.js";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(file("longterm-display-v547.js"),ctx);
const browser=ctx.window.STLongterm;
const DAY=86400000,now=Date.parse("2026-12-27T01:00:00Z"),from=Date.parse("2003-01-01"),to=Date.parse("2026-12-26");
const rows=Array.from({length:(to-from)/DAY+1},(_,i)=>({date:new Date(from+i*DAY).toISOString().slice(0,10),price:100+i*.02+Math.sin(i/10)*10})).filter(r=>![0,6].includes(new Date(r.date).getUTCDay()));
const gold=rows.map((r,i)=>({...r,price:200+i*.04+Math.cos(i/15)*5}));
const d=buildAnalysis({rows,quality:{}},{rows:gold,quality:{}},now);
let n=0;const test=(name,fn)=>{fn();console.log("PASS "+name);n++};
test("real server engine synthetic output accepted on both sides",()=>{assert.equal(validAnalysis(d,now),true);assert.equal(browser.valid(d,now),true)});
test("table includes observed dates, count, coverage and gaps",()=>{const s=browser.rowLabel(5,d.metrics[5]);assert.match(s,/공통 관측일 \(\d+\.\d%\) · 최대 공백 \d+일/);assert.ok(s.includes(d.metrics[5].period.actualFrom));assert.ok(s.includes(d.metrics[5].period.observations.toLocaleString("ko-KR")))});
test("valid cycle evidence includes exact actual dates",()=>{const v=d.cycles[0];assert.ok(browser.cycleEvidence(v).includes(v.period.actualFrom));assert.ok(browser.cycleEvidence(v).includes(v.period.actualTo));assert.match(browser.cycleEvidence(v),/공통 관측일/)});
for(const [label,mutate] of Object.entries({
 coverage:x=>x.metrics[5].period.observations=1,
 gap:x=>x.metrics[5].period.maxGapDays=15,
 boundary:x=>x.metrics[5].period.actualFrom="2022-01-31",
 reversed:x=>x.metrics[5].period.actualTo=x.metrics[5].period.actualFrom,
 moreThanDays:x=>x.metrics[5].period.observations=100000,
 wrongRequest:x=>x.metrics[5].period.requestedFrom="2021-01-01",
 wrongReturn:x=>x.metrics[5].silverReturn+=1,
 wrongMdd:x=>x.metrics[5].silverMdd.value=-99,
 wrongMddDate:x=>x.metrics[5].silverMdd.peakDate="1900-01-01",
 wrongSeries:x=>x.seriesByYears[5][0].silverIndex=99,
 negativeSeries:x=>x.seriesByYears[5][1].goldIndex=-1,
 wrongComparison:x=>x.comparison=[],
 wrongCycleId:x=>x.cycles[0].id="bad",
 cycleCoverage:x=>x.cycles[0].period.observations=1,
 wrongCycleValue:x=>x.cycles[0].silver.change+=500,
 invalidDate:x=>x.generatedAt="invalid",
 missingCycle:x=>x.cycles.pop()
})){test("reject "+label+" on server and browser",()=>{const x=structuredClone(d);mutate(x);assert.equal(validAnalysis(x,now),false);assert.equal(browser.valid(x,now),false)})}
test("stale result rejected by both",()=>{assert.equal(validAnalysis(d,now+15*DAY),false);assert.equal(browser.valid(d,now+15*DAY),false)});
test("unsupported cycle valid when explicitly unavailable",()=>{let x=structuredClone(d);x.cycles[0]={...x.cycles[0],period:null,silver:null,gold:null};assert.equal(validAnalysis(x,now),true);assert.equal(browser.valid(x,now),true);assert.equal(browser.cycleEvidence(x.cycles[0]),"공통 관측 범위 확인 불가")});
test("malicious period dates never inserted in row labels",()=>{const x=structuredClone(d.metrics[5]);x.period.actualFrom="<img src=x>";assert.equal(browser.rowLabel(5,x),"자료 확인 불가")});
// Independently exercise existing middleware build() with imports for actual validation and a stub for
// unrelated release shell. The production route is not invoked and no network or DB I/O occurs.
const middleware=file("functions/_middleware.js");
const importsRewritten=middleware.replace(/from "\.\/_lib\/([^"]+)"/g,(_,name)=>'from "'+new URL("../functions/_lib/"+name,import.meta.url).href+'"').replace('from "../home-history-v5507.js"','from "'+new URL("../home-history-v5507.js",import.meta.url).href+'"').replace(/import \{releaseRequest\} from "[^"]+";/,"const releaseRequest=()=>{throw Error('not used in unit test')};");
const mod=await import("data:text/javascript;base64,"+Buffer.from(importsRewritten).toString("base64"));
const realDate=Date.now;
try{Date.now=()=>now;
test("SSR compare and risk contain the same observed count as browser",()=>{for(const [kind,key] of [["compare","vgTable"],["risk","riskTable"]]){const h=mod.build(kind,null,null,d,null).html[key];assert.match(h,/공통 관측일/);for(const y of [5,10,20])assert.ok(h.includes(browser.rowLabel(y,d.metrics[y])))}});
test("SSR Fed labels preserve result and provenance",()=>{const a=mod.build("fed",null,null,d,null);for(let i=0;i<3;i++)assert.ok(a.values["c"+(i+1)].includes(browser.cycleEvidence(d.cycles[i])))});
test("SSR invalid long-term does not display metrics",()=>{const x=structuredClone(d);x.metrics[5].period.observations=1;assert.equal(mod.build("compare",null,null,x,null).html.vgTable,undefined)});
const current={xagUsd:31.1034768,usdKrw:1300,updatedAt:new Date(now-1000).toISOString(),fetchedAt:new Date(now).toISOString(),fxDate:"2026-12-26"},premium={mode:"actual",theoretical1kg:1400000,customerBuy:1800000,customerSell:1250000,premiumPct:(1800000/1400000-1)*100,roundTripGapPct:(1-1250000/1800000)*100,quoteAt:new Date(now-10000).toISOString(),fetchedAt:new Date(now).toISOString()};
test("SSR kg distinguishes international reference and bank basis",()=>{const a=mod.build("kg",current,premium,null,null).values;assert.equal(a.p,"1,300,000원");assert.equal(a.i1,"1,400,000원");assert.match(a.heroQuoteSource,/은행 고시/);assert.notEqual(a.src,a.heroQuoteSource)});
test("unchecked premium leaves bank source empty",()=>{const a=mod.build("kg",current,{...premium,customerBuy:0},null,null).values;assert.equal(a.heroQuoteSource,undefined)});
}finally{Date.now=realDate}
test("static examples arithmetic",()=>{assert.equal(31.1034768*1300/31.1034768*1000,1300000);assert.equal(Math.round((105/110-1)*10000)/100,-4.55);assert.equal(Math.round((90/150-1)*100),-40);assert.equal(Math.round((1.2*.95-1)*100),14)});
test("static source explains current separate thresholds",()=>{const h=file("data-sources.html");assert.match(h,/60% 이상/);assert.match(h,/55% 이상/);assert.match(h,/가상 입력/);assert.match(h,/가격 기준시각과 환율 기준일/);assert.match(h,/원본 출처/)});
test("all new headings preserved as existing URLs, no new index page",()=>{for(const slug of ["about","data-sources","silver-price-1kg","silver-risk","silver-vs-gold","fed-silver-gold","metal-comparison"]){const h=file(slug+".html");assert.match(h,new RegExp('rel="canonical" href="https://silver-today.com/'+slug+'"'));assert.equal((h.match(/<h1\b/g)||[]).length,1)}});
test("1kg client and HTML both expose bank source separately",()=>{const h=file("silver-price-1kg.html");assert.match(h,/id="heroQuoteSource"/);assert.match(h,/set\("heroQuoteSource",l.source\)/);assert.match(h,/href="#kg-quote-basis"/)});
test("only intended sitemap lastmod entries updated, no new preview route",()=>{const x=file("sitemap.xml");for(const s of ["about","data-sources","silver-price-1kg","silver-risk","silver-vs-gold","fed-silver-gold"])assert.match(x,new RegExp(s+"</loc><lastmod>2026-12-"+(["silver-price-1kg","silver-vs-gold"].includes(s)?"30":"28")));assert.doesNotMatch(x,/commodity-dashboard-v550|silver-observatory-v550/)});
console.log(n+" checks passed (synthetic, not market data).");
