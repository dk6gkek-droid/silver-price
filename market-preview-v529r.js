/* V52.9R9 on-demand real preview QA; no credentials or raw series displayed. */
(function(){
"use strict";
const $=id=>document.getElementById(id),OZ=31.1034768,DAY=86400000;
const positive=v=>typeof v==="number"&&Number.isFinite(v)&&v>0;
const near=(a,b)=>positive(a)&&positive(b)&&Math.abs(a/b-1)<1e-7;
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v;
const stamp=(v,days)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=Date.now()+600000&&Date.now()-Date.parse(v)<=days*DAY;
const safeDiag=d=>d&&typeof d==="object"?{source:["spot","history","fx","internal"].includes(d.source)?d.source:"internal",code:["network_error","redirect_blocked","timeout","upstream_http","invalid_json","body_read_error","body_too_large","quote_schema","history_schema","fx_schema","cooldown","invalid_cache","no_observations","unknown"].includes(d.code)?d.code:"unknown",upstreamStatus:Number.isInteger(d.upstreamStatus)&&d.upstreamStatus>=300&&d.upstreamStatus<=599?d.upstreamStatus:null}:null;
const jobs=[...["XAU","XPT"].map(symbol=>({kind:"quote",symbol,path:"/api/market-quote-v526?symbol="+symbol})),...["XAU","XPT"].flatMap(symbol=>[{kind:"history",symbol,currency:"KRW",days:365,path:"/api/asset-history-v526?symbol="+symbol+"&currency=KRW&days=365"},{kind:"history",symbol,currency:"USD",days:7305,path:"/api/asset-history-v526?symbol="+symbol+"&currency=USD&days=7305"}]),{kind:"pair",days:7305,path:"/api/gold-platinum-v529?days=7305"}];
const palladiumJobs=[{kind:"quote",symbol:"XPD",path:"/api/market-quote-v526?symbol=XPD"},{kind:"history",symbol:"XPD",currency:"KRW",days:365,path:"/api/asset-history-v526?symbol=XPD&currency=KRW&days=365"},{kind:"history",symbol:"XPD",currency:"USD",days:7305,path:"/api/asset-history-v526?symbol=XPD&currency=USD&days=7305"}];
const copperJobs=[{kind:"copperR9",symbol:"HG",path:"/api/copper-unit-v529r5"}];
const fxJob={kind:"fx",symbol:"USD/KRW",path:"/api/fx-status-v529r4"};
const focusedJobs=[fxJob];
const regressionJobs=[...jobs,fxJob];
function period(d,j){
 const p=d.period;
 if(!p||!date(p.requestedFrom)||!date(p.requestedTo)||!date(p.actualFrom)||!date(p.actualTo)||p.actualFrom<p.requestedFrom||p.actualTo>p.requestedTo||p.actualFrom>p.actualTo||(Date.parse(p.requestedTo)-Date.parse(p.requestedFrom))/DAY+1!==j.days||!Number.isInteger(p.observations)||p.observations<1||p.observations>j.days||typeof p.complete!=="boolean"||!Array.isArray(d.points)||!d.points.length)throw Error("period_contract");
 let prev="";for(const r of d.points){if(!date(r.date)||r.date<=prev||r.date<p.actualFrom||r.date>p.actualTo)throw Error("points_contract");prev=r.date}
 if(d.points[0].date!==p.actualFrom||d.points.at(-1).date!==p.actualTo)throw Error("edges");
 return {requestedFrom:p.requestedFrom,requestedTo:p.requestedTo,actualFrom:p.actualFrom,actualTo:p.actualTo,observations:p.observations,maxGapDays:p.maxGapDays,complete:p.complete};
}
function validate(d,j){
 if(j.kind==="copperR9"){
  if(d.version!=="v529r9"||!["pass","pending"].includes(d.status)||typeof d.keyConfigured!=="boolean"||typeof d.conversion!=="boolean"||!d.history||d.nativeUnit!=="USD/lb"||!d.quota||typeof d.quota.available!=="boolean"||d.quota.limit!==3500||!d.quota.refreshDue||typeof d.quota.lockActive!=="boolean")throw Error("copper_r9_contract");
  if(d.status==="pass"&&(!d.quota.available||!d.keyConfigured||d.delayMinutes!==15||d.spotState!=="ok"||d.historyState!=="ok"||!d.conversion||!d.history.coverage||d.history.observations<15||d.history.matchedObservations<15||d.spotHttp!==200||d.historyHttp!==200||!Number.isInteger(d.quota.used)||d.quota.used<0||d.quota.used>d.quota.limit||!stamp(d.quoteAt,1/24)))throw Error("copper_r9_pass");
  return {status:d.status,keyConfigured:d.keyConfigured,spotState:d.spotState,spotHttp:d.spotHttp,historyState:d.historyState,historyHttp:d.historyHttp,delayMinutes:d.delayMinutes,nativeUnit:d.nativeUnit,quoteAt:d.quoteAt,fxDate:d.fxDate,conversion:d.conversion,history:d.history,quota:d.quota};
 }
 if(j.kind==="copper"){
  if(d.version!=="v529r5")throw Error("version");
  if(d.status==="alternative_pending"&&d.diagnostic)return {status:"alternative_pending",diagnostic:safeDiag(d.diagnostic)};
  if(d.source!=="goldprice.dev"||d.nativeUnit!=="pound"||d.nativeCurrency!=="USD"||d.goldApiUnitStatus!=="unverified"||d.contractType!=="spot"||d.spot?.delayMinutes!==15||!positive(d.spot?.usdPerLb)||!stamp(d.spot.updatedAt,1)||!d.history)throw Error("alternative_contract");
  const check=(p,r,k)=>near(k?.perLb,p*r)&&near(k?.perGram,p*r/453.59237)&&near(k?.perKg,k.perGram*1000)&&near(k?.perTonne,k.perKg*1000);
  if(d.krw&&!check(d.spot.usdPerLb,d.fx?.usdKrw,d.krw))throw Error("copper_conversion");
  const h=d.history,m=h.latestMatched;
  if(m&&!check(m.usdPerLb,m.fxRate,m.krw))throw Error("history_conversion");
  if(d.status==="alternative_pass"&&(!d.krw||!m||h.coverage!==true||h.observations<4||h.matchedObservations<4||d.fx?.state==="stale"))throw Error("coverage");
  return {status:d.status==="alternative_pass"?"alternative_pass":"alternative_pending",source:d.source,nativeUnit:d.nativeUnit,goldApiUnitStatus:d.goldApiUnitStatus,spot:d.spot,fx:d.fx,krw:d.krw,history:h};
 }
 if(j.kind==="fx"){
  const p=d.period;if(d.version!=="v529r4"||d.source!=="Frankfurter"||!stamp(d.fetchedAt,7)||!p||typeof p.complete!=="boolean"||!Number.isInteger(p.observations)||!date(p.actualFrom)||!date(p.actualTo)||!["fresh","refreshed","stale"].includes(d.state))throw Error("fx_contract");
  const verified=d.state!=="stale"&&p.complete&&["full","incremental"].includes(d.refreshMode)&&stamp(d.baselineFetchedAt,36500)&&date(d.refreshFrom)&&date(d.refreshTo)&&Number.isInteger(d.refreshedObservations)&&d.refreshedObservations>0;
  return {status:verified?"pass":d.state==="stale"?"fx_stale":"coverage_pending",fxState:d.state,refreshMode:d.refreshMode,refreshFrom:d.refreshFrom,refreshTo:d.refreshTo,refreshedObservations:d.refreshedObservations,baselineFetchedAt:d.baselineFetchedAt,observations:p.observations,actualFrom:p.actualFrom,actualTo:p.actualTo,maxGapDays:p.maxGapDays,complete:p.complete,diagnostic:safeDiag(d.diagnostic)};
 }
 if(j.kind==="quote"){
 if(d.version!=="v526"||d.symbol!==j.symbol||d.nativeCurrency!=="USD"||!positive(d.priceUsd)||!stamp(d.updatedAt,4)||!stamp(d.dataStatus?.quoteFetchedAt,2))throw Error("quote_contract");
 if(j.symbol==="HG"){if(d.nativeUnit!==null||d.krw!==null||d.unitStatus!=="unverified")throw Error("HG_unit_guard");return {status:"unit_pending",symbol:j.symbol,priceUsd:d.priceUsd,updatedAt:d.updatedAt,quoteState:d.dataStatus.quote,diagnostic:safeDiag(d.dataStatus?.quoteDiagnostic)}}
 if(d.nativeUnit!=="troy oz")throw Error("unit_contract");
 if(!d.krw||!d.fx)return {status:"fx_pending",symbol:j.symbol,priceUsd:d.priceUsd,updatedAt:d.updatedAt,diagnostic:safeDiag(d.dataStatus?.fxDiagnostic)};
 if(!date(d.fx.date)||!near(d.krw.perGram,d.priceUsd*d.fx.usdKrw/OZ)||!near(d.krw.perDon,d.krw.perGram*3.75)||!near(d.krw.perTroyOz,d.priceUsd*d.fx.usdKrw))throw Error("conversion");
 return {status:"pass",symbol:j.symbol,priceUsd:d.priceUsd,krwPerDon:d.krw.perDon,updatedAt:d.updatedAt,fxDate:d.fx.date,quoteState:d.dataStatus.quote,diagnostic:safeDiag(d.dataStatus?.quoteDiagnostic)};
 }
 if(j.kind==="history"){
 if(d.version!=="v526"||d.symbol!==j.symbol||d.currency!==j.currency||d.unit!=="troy oz"||!stamp(d.dataStatus?.priceFetchedAt,7))throw Error("history_contract");
 const p=period(d,j);if(d.points.some(r=>!positive(r.price)))throw Error("price_points");
 if(p.complete!==!!d.periodStats)throw Error("stats_guard");
 if(p.complete&&Math.abs(d.periodStats.returnPct-(d.points.at(-1).price/d.points[0].price-1)*100)>1e-5)throw Error("return_formula");
 return {status:p.complete?(j.currency==="KRW"&&d.dataStatus.fx==="stale"?"fx_stale":d.dataStatus.price==="stale"?"price_stale":"pass"):"coverage_pending",...p,priceState:d.dataStatus.price,fxState:d.dataStatus.fx,priceDiagnostic:safeDiag(d.dataStatus.priceDiagnostic),fxDiagnostic:safeDiag(d.dataStatus.fxDiagnostic)};
 }
 if(d.version!=="v529"||d.symbols?.join(",")!=="XAU,XPT"||d.currency!=="USD"||d.unit!=="troy oz"||!stamp(d.dataStatus?.goldFetchedAt,7)||!stamp(d.dataStatus?.platinumFetchedAt,7))throw Error("pair_contract");
 const p=period(d,j);if(d.points.some(r=>!positive(r.goldUsd)||!positive(r.platinumUsd)||!near(r.ratioPct,r.platinumUsd/r.goldUsd*100)))throw Error("ratio_formula");
 if(p.complete!==!!d.stats||d.latest?.date!==p.actualTo||!near(d.latest?.ratioPct,d.points.at(-1).ratioPct))throw Error("pair_stats_guard");
 return {status:p.complete?"pass":"coverage_pending",...p,latestRatio:d.latest.ratioPct,latestDownCrossDate:d.stats?.latestDownCrossDate??null,goldDiagnostic:safeDiag(d.dataStatus.goldDiagnostic),platinumDiagnostic:safeDiag(d.dataStatus.platinumDiagnostic)};
}
// No forced refresh or stress traffic. Check actual rendered page only within safe cache window.
function safeWindow(r,now=Date.now()){
 return r?.status==="pass"&&r.quota?.available===true&&!r.quota.lockActive&&!r.quota.cooldownUntil&&Number.isInteger(r.quota.used)&&[r.quota.refreshDue?.spot,r.quota.refreshDue?.history].every(t=>Number.isFinite(t)&&t>now+60000);
}
function compareCache(a,b){
 const sameMonth=a?.quota?.month===b?.quota?.month,delta=sameMonth&&Number.isInteger(a?.quota?.used)&&Number.isInteger(b?.quota?.used)?b.quota.used-a.quota.used:null;
 return {kind:"copperCache",symbol:"HG",status:a?.status==="pass"&&b?.status==="pass"&&sameMonth&&delta===0&&a.quoteAt===b.quoteAt&&a.fxDate===b.fxDate&&JSON.stringify(a.history)===JSON.stringify(b.history)?"pass":"pending",usedBefore:a?.quota?.used??null,usedAfter:b?.quota?.used??null,delta,sameMonth,sameQuote:a?.quoteAt===b?.quoteAt,sameHistory:JSON.stringify(a?.history)===JSON.stringify(b?.history)};
}
function checkPage(doc,header){
 const m=doc.querySelector("#cu-market-state"),quote=doc.querySelector("#cu-live");
 const panelIds=["7-USD","7-KRW","30-USD","30-KRW"];
 const charts=panelIds.filter(id=>doc.querySelector("#cu-panel-"+id+" svg.cu-chart-svg")).length;
 const defaultPanel=panelIds.every(id=>!!doc.querySelector("#cu-panel-"+id)&&doc.querySelector("#cu-panel-"+id).hasAttribute("hidden")===(id!=="30-USD"));
 const source=!!quote?.querySelector('a[href="https://goldprice.dev"]'),chartSource=!!m?.querySelector('a[href="https://goldprice.dev"]'),noindex=/noindex/i.test(doc.querySelector('meta[name="robots"]')?.content||"")&&/noindex/i.test(header||"");
 const quoteOk=m?.dataset.version==="v529r9"&&m.dataset.spot==="ok"&&m.dataset.history==="ok"&&m.dataset.krw==="yes"&&Number(m.dataset.rows)>=15&&/15분 지연/.test(quote?.textContent||"");
 const controls=doc.querySelectorAll("[data-cu-days]").length===2&&doc.querySelectorAll("[data-cu-currency]").length===2;
 return {kind:"copperPage",symbol:"HG",status:quoteOk&&charts===4&&defaultPanel&&source&&chartSource&&noindex&&controls?"pass":"pending",quoteOk,charts,defaultPanel,source,chartSource,noindex,controls,observations:Number(m?.dataset.rows)||0};
}
async function verifyPage(first){
 if(!safeWindow(first))return [{kind:"copperPage",symbol:"HG",status:"pending",reason:"cache_window_or_initial_data_not_ready"},{kind:"copperCache",symbol:"HG",status:"pending",reason:"not_run"}];
 let page,second;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 try{const r=await fetch("/copper-price",{signal:controller.signal,cache:"no-store",headers:{Accept:"text/html"}});
  if(!r.ok)page={kind:"copperPage",symbol:"HG",status:"pending",http:r.status};
  else page=checkPage(new DOMParser().parseFromString(await r.text(),"text/html"),r.headers.get("X-Robots-Tag"));
  if(!safeWindow(first))return [page,{kind:"copperCache",symbol:"HG",status:"pending",reason:"refresh_window_changed"}];
  const q=await fetch("/api/copper-unit-v529r5",{signal:controller.signal,cache:"no-store",headers:{Accept:"application/json"}});
  if(q.ok)second=validate(await q.json(),copperJobs[0]);
 }catch{page=page||{kind:"copperPage",symbol:"HG",status:"pending",reason:"page_or_response_error"}}
 finally{clearTimeout(timer)}
 return [page,compareCache(first,second)];
}

let report=null,busy=false;
async function run(mode="full"){
 const selected=mode==="integrated"?[...regressionJobs,...palladiumJobs]:mode==="palladium"?palladiumJobs:mode==="copper"?copperJobs:mode==="focused"?focusedJobs:regressionJobs;
 if(busy)return;if(!/^[a-z0-9-]+\.silver-price\.pages\.dev$/.test(location.hostname)||location.protocol!=="https:"){$("qa-status").textContent="실제 실버투데이 Preview 주소에서만 실행할 수 있습니다.";return}
 busy=true;$("qa-run").disabled=true;$("qa-focused").disabled=true;$("qa-copper").disabled=true;$("qa-palladium").disabled=true;$("qa-integrated").disabled=true;$("qa-copy").disabled=true;report={version:"v531",mode,host:location.hostname,startedAt:new Date().toISOString(),results:[]};
 for(const [i,j] of selected.entries()){
 $("qa-status").textContent=(i+1)+"/"+selected.length+" 검사 중";
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),75000);
 let result;try{const r=await fetch(j.path,{signal:ctrl.signal,cache:"no-store",headers:{Accept:"application/json"}});if(!r.ok){let d=null;try{d=await r.json()}catch{}result={status:"http_error",http:r.status,diagnostic:safeDiag(d?.diagnostic)}}else result=validate(await r.json(),j)}catch{result={status:"response_or_contract_error"}}finally{clearTimeout(timer)}
 report.results.push({kind:j.kind,symbol:j.symbol??"XAU,XPT",currency:j.currency??null,days:j.days??null,...result});$("qa-output").textContent=JSON.stringify(report,null,2);
 // Stop if the entire preview is disabled or authorization is unavailable; no retries.
 if(result.http===403||result.http===404||result.http===401||result.http===429||result.diagnostic?.upstreamStatus===429||result.priceDiagnostic?.upstreamStatus===429||result.fxDiagnostic?.upstreamStatus===429||result.goldDiagnostic?.upstreamStatus===429||result.platinumDiagnostic?.upstreamStatus===429){report.stoppedEarly=true;break}
 }
 if(mode==="copper"&&report.results[0]){ $("qa-status").textContent="실제 페이지 및 캐시 재사용 확인 중";report.results.push(...await verifyPage(report.results[0])); }
 report.finishedAt=new Date().toISOString();report.pass=report.results.filter(x=>x.status==="pass").length;report.alternativePass=report.results.filter(x=>x.status==="alternative_pass").length;report.pending=report.results.length-report.pass-report.alternativePass;
 $("qa-output").textContent=JSON.stringify(report,null,2);$("qa-status").textContent="검사 종료 · 통과 "+report.pass+" / 확인 필요 "+report.pending+" · V53.1 출시 후보 검수";$("qa-copy").disabled=false;$("qa-run").disabled=false;$("qa-focused").disabled=false;$("qa-copper").disabled=false;$("qa-palladium").disabled=false;$("qa-integrated").disabled=false;busy=false;
}
$("qa-integrated").addEventListener("click",()=>run("integrated"));
$("qa-palladium").addEventListener("click",()=>run("palladium"));
$("qa-run").addEventListener("click",()=>run("full"));$("qa-focused").addEventListener("click",()=>run("focused"));$("qa-copper").addEventListener("click",()=>run("copper"));$("qa-copy").addEventListener("click",async()=>{if(!report)return;try{await navigator.clipboard.writeText(JSON.stringify(report,null,2));$("qa-status").textContent="검수 결과 복사 완료"}catch{$("qa-status").textContent="아래 결과를 선택해서 복사해 주세요."}});
})();