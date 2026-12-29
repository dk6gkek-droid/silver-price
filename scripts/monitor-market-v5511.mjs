// Read only public production URLs. Existing endpoint caches/quotas own refresh/recovery.
import {appendFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {homeHistory} from "../home-history-v5507.js";
const BASE="https://silver-today.com",HOUR=3600000,DAY=24*HOUR;
const good=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const stamp=(v,now)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=now+600000?Date.parse(v):null;
const day=(v,now)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v&&Date.parse(v)<=now?Date.parse(v):null;
const check=(resource,status,code,extra={})=>({resource,status,code,...extra});
const level=(a,b)=>a==="error"||b==="error"?"error":a==="warning"||b==="warning"?"warning":"ok";
const error=(r,c)=>check(r,"error",c);
const warn=(r,c,extra)=>check(r,"warning",c,extra);
const ok=(r,c,extra)=>check(r,"ok",c,extra);
function age(v,now,soft,hard){
 const t=stamp(v,now);if(t===null)return {status:"error",ageHours:null};
 const a=Math.max(0,(now-t)/HOUR);
 return {status:a>hard?"error":a>soft?"warning":"ok",ageHours:Math.round(a*10)/10};
}
export function quoteCheck(symbol,d,now){
 const silver=symbol==="XAG",quote=silver?d?.xagUsd:d?.priceUsd,rate=silver?d?.usdKrw:d?.fx?.usdKrw,fxDate=silver?d?.fxDate:d?.fx?.date;
 if(!good(quote)||(!silver&&(d?.symbol!==symbol||d?.nativeCurrency!=="USD"||d?.nativeUnit!=="troy oz")))return error(symbol,"quote_schema");
 const q=age(d?.updatedAt,now,24,96),f=age(silver?d?.fetchedAt:d?.dataStatus?.quoteFetchedAt,now,2,48);
 const fx=day(fxDate,now),fxAge=fx===null?null:Math.floor((now-fx)/DAY);
 const state=silver?d?.snapshotStatus:d?.dataStatus?.quote;
 if(!["cached","saved","fresh"].includes(state))return error(symbol,"cache_state_unknown");
 const fxValid=good(rate)&&fx!==null&&now-fx<=7*DAY;
 const converted=silver||good(d?.krw?.perDon)&&Math.abs(d.krw.perDon/(quote*rate/31.1034768*3.75)-1)<1e-6;
 const status=level(level(q.status,f.status),!fxValid||!converted?"error":state==="saved"||fxAge>=5||(!silver&&d?.dataStatus?.fx==="saved")?"warning":"ok");
 const code=!fxValid?"fx_unavailable":!converted?"conversion_invalid":q.status!=="ok"?"quote_age":f.status!=="ok"?"cache_age":state==="saved"||(!silver&&d?.dataStatus?.fx==="saved")?"saved_fallback":fxAge>=5?"fx_age":"valid";
 return check(symbol,status,code,{quoteAgeHours:q.ageHours,cacheAgeHours:f.ageHours,fxAgeDays:fxAge});
}
export function historyCheck(d,headers,now){
 const m=homeHistory(d,{xagUsd:1,updatedAt:new Date(now).toISOString()},now);
 if(!m||!m.ranges[365]||!m.ranges[90]||!m.ranges[30]||Object.values(m.metrics).some(x=>!x))return error("XAG_history","history_coverage");
 const date=headers.get("X-Silver-History-Last-Date"),raw=headers.get("X-Silver-Cache-Age"),state=headers.get("X-Silver-Cache-State");
 if(date!==m.last||raw===null||!/^\d+$/.test(raw)||Number(raw)>7*86400||!["fresh","stale"].includes(state))return error("XAG_history","history_metadata");
 return check("XAG_history",state==="stale"||Number(raw)>=86400?"warning":"ok",state==="stale"||Number(raw)>=86400?"saved_fallback":"valid",{lastDate:m.last,observations:m.ranges[365].rows.length});
}
function tag(html,id){return html.match(new RegExp('<[^>]+\\bid=["\']'+id+'["\'][^>]*>','i'))?.[0]||""}
function attr(t,n){return t.match(new RegExp('\\b'+n+'=["\']([^"\']*)["\']','i'))?.[1]||""}
export function copperCheck(html){
 const t=tag(html,"cu-market-state"),spot=attr(t,"data-spot"),history=attr(t,"data-history"),raw=attr(t,"data-rows"),krw=attr(t,"data-krw");
 if(!t||attr(t,"data-version")!=="v529r9")return error("HG","render_missing");
 const states=[spot,history];
 if(states.some(s=>["rate_limited","budget_exhausted","access_required"].includes(s)))return warn("HG",states.find(s=>["rate_limited","budget_exhausted","access_required"].includes(s)));
 if(states.some(s=>["db_required","db_unavailable","unavailable"].includes(s)))return error("HG","source_unavailable");
 if(!/^\d+$/.test(raw)||Number(raw)<15||Number(raw)>30||krw!=="yes")return error("HG","data_incomplete");
 if(states.some(s=>s!=="ok"))return warn("HG","refresh_pending",{observations:Number(raw)});
 // Existing public marker reports state/coverage, not a machine-readable quote timestamp.
 return ok("HG","render_valid",{observations:Number(raw)});
}
export function homeCheck(html){
 const required=["change1d","change1w","change1m","change1y"];
 const value=id=>{const t=tag(html,id);return t?html.slice(html.indexOf(t)+t.length).split("<")[0].trim():""};
 if(!required.every(id=>tag(html,id))||!tag(html,"homeHistoryChart"))return error("home_html","markup_missing");
 const full=required.every(id=>/^[+-]?\d+(?:\.\d+)?%$/.test(value(id)));
 const t=tag(html,"homeHistoryChart"),after=html.slice(html.indexOf(t)+t.length);
 // The shared renderer inserts SVG directly inside the chart container.
 return full&&/^\s*<svg\b/i.test(after)?ok("home_html","server_rendered"):warn("home_html","initial_data_missing");
}
async function get(path,fetcher){
 try{
  const r=await fetcher(BASE+path,{redirect:"manual",signal:AbortSignal.timeout(45000),headers:{Accept:"application/json, text/html;q=0.9","User-Agent":"SilverToday-Market-Monitor/55.0.11"}});
  if(!r.ok){
   // Inspect a bounded error prefix only. Never publish upstream bodies.
   if(r.status>=500&&r.body){
    const reader=r.body.getReader();
    try{
     let prefix="";
     while(prefix.length<16384){
      const {done,value}=await reader.read();if(done)break;
      prefix+=new TextDecoder().decode(value.subarray(0,16384-prefix.length));
      if(/(?:error(?: code)?|cf-error-code)[^0-9]{0,50}1102\b|worker exceeded resource limits/i.test(prefix))return {issue:"cloudflare_1102"};
     }
    }catch{}finally{reader.cancel().catch(()=>{})}
   }
   return {status:r.status};
  }
  const html=path==="/"||path==="/copper-price"||path==="/wall-street-indicators",type=r.headers.get("content-type")||"";
  if(!type.includes(html?"text/html":"application/json"))return {issue:"content_type"};
  const reader=r.body?.getReader();if(!reader)return {issue:"body_missing"};
  const decoder=new TextDecoder();let body="",size=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>1500000){await reader.cancel();return {issue:"body_limit"}}body+=decoder.decode(value,{stream:true})}body+=decoder.decode()}
  finally{reader.releaseLock()}
  try{return {data:html?body:JSON.parse(body),headers:r.headers}}catch{return {issue:"invalid_json"}}
 }catch(e){return {issue:e?.name==="TimeoutError"||e?.name==="AbortError"?"timeout":"network_error"}}
}
function responseError(resource,r){
 if(r.issue)return error(resource,r.issue);
 if(r.status===429)return warn(resource,"rate_limited");
 return error(resource,r.status?"http_"+r.status:"response_missing");
}
// Warm existing bounded APIs before rendering the shared indicators.
const analysisRoutes=[
 ["longterm","/api/longterm"],
 ["KRW365","/api/metal-comparison-v535?currency=KRW&days=365"],
 ["XPT1826","/api/asset-history-v526?symbol=XPT&currency=KRW&days=1826"],
 ["indicators","/wall-street-indicators"],
 ["KRW30","/api/metal-comparison-v535?currency=KRW&days=30"],
 ["JPY30","/api/jp-comparison-v5392?currency=JPY&days=30"],
 ["JPY365","/api/jp-comparison-v5392?currency=JPY&days=365"],
 ["XPT365","/api/asset-history-v526?symbol=XPT&currency=KRW&days=365"],
 ["gold_platinum","/api/gold-platinum-v529?days=7305"]
];
export function analysisCheck(name,d,now){
 if(name==="indicators"){
  const ratio=typeof d==="string"&&d.includes("마지막 공통 관측일 금은비");
  const impact=typeof d==="string"&&d.includes("최근 30일 원화 가격 변화");
  if(!ratio||!impact)return error(name,ratio?"missing_impact":impact?"missing_ratio":"missing_analysis");
  if(d.includes("data-impact-fallback"))return warn(name,"last_good_snapshot");
  if((d.match(/환율 없는 가격일/g)||[]).length!==16)return warn(name,"partial_impact");
  const dates=[...d.matchAll(/(\d{4}-\d\d-\d\d) ~ (\d{4}-\d\d-\d\d)<br>\d+일/g)].map(m=>m[2]);
  if(dates.length!==16||dates.some(v=>day(v,now)===null))return error(name,"invalid_dates");
  return new Set(dates).size>1||dates[0]!==new Date(now-DAY).toISOString().slice(0,10)?warn(name,"impact_date_lag"):ok(name,"rendered");
 }
 const long=name==="longterm",pair=name==="gold_platinum",asset=name.startsWith("XPT");
 const p=long?d?.metrics?.[20]?.period:d?.period;
 if(name==="KRW365"&&d?.state==="unavailable"){
  if(d.fxAvailable===false)return error(name,"fx_unavailable");
  const missing=["XAG","XAU","XPT","XPD"].find(id=>Array.isArray(d.statuses)&&d.statuses.some(s=>s?.symbol===id&&s.available===false));
  if(missing)return error(name,"missing_"+missing);
 }
 const t=stamp(d?.generatedAt,now),end=day(p?.actualTo,now);
 if(t===null||end===null||!Number.isInteger(p.observations)||p.observations<2||end>=Math.floor(now/DAY)*DAY)return error(name,"invalid_period");
 if(!long){
  const days=pair?7305:Number(name.slice(3)),currency=pair?"USD":asset?"KRW":name.slice(0,3);
  if(d.currency!==currency||!Array.isArray(d.points)||!d.points.length||d.points.at(-1)?.date!==p.actualTo||
     (asset?d.symbol!=="XPT":pair?!good(d.latest?.ratioPct):d.days!==days||d.assets?.length!==4))return error(name,"invalid_analysis");
  if(!p.complete||(!pair&&!asset&&d.state!=="complete"))return warn(name,"partial");
  if(now-t>10*60000||p.requestedTo!==new Date(now-DAY).toISOString().slice(0,10)||p.requestedFrom!==new Date(now-days*DAY).toISOString().slice(0,10))return error(name,"outdated_window");
 }
 const extra={observations:p.observations};
 if(long&&(d.finalCache==="stale"||now-t>2*DAY))return warn(name,"longterm_refresh_pending",extra);
 if(asset&&(d.dataStatus?.fx==="stale"||d.dataStatus?.price==="stale")||d.fxSaved||(Array.isArray(d.statuses)&&d.statuses.some(s=>s?.saved)))return warn(name,"saved_source",extra);
 return end<Math.floor(now/DAY)*DAY-DAY?warn(name,"last_observation_lag",extra):ok(name,"complete",extra);
}
export async function runMonitor({fetcher=fetch,clock=Date.now,analysis=false}={}){
 const results=[],probe=async(resource,path,validate)=>{const r=await get(path,fetcher);return r.data!==undefined?validate(r.data,r.headers,clock()):responseError(resource,r)};
 // Check public release gate first; do not probe disabled precious-metal endpoints.
 const release=await get("/release-info.json",fetcher);
 const mode=release.data?.mode;
 if(!["live","stage","off"].includes(mode))results.push(error("release","release_unavailable"));
 else results.push(mode==="live"?ok("release","live"):warn("release","not_live"));
 // Two at a time at most, no immediate retries or direct provider requests.
 results.push(...await Promise.all([probe("XAG","/api/current?v=547",(d,h,n)=>quoteCheck("XAG",d,n)),probe("XAG_history","/api/home-history-v5510",historyCheck)]));
 if(mode==="live"||mode==="stage"){
  for(const batch of [["XAU","XPT"],["XPD"]])results.push(...await Promise.all(batch.map(s=>probe(s,"/api/market-quote-v526?symbol="+s,(d,h,n)=>quoteCheck(s,d,n)))));
  const hg=await get("/copper-price",fetcher);
  results.push(hg.status===404?warn("HG","not_public_or_missing"):hg.data!==undefined?copperCheck(hg.data):responseError("HG",hg));
 }else for(const s of ["XAU","XPT","XPD","HG"])results.push(warn(s,"not_checked_release_gate"));
 results.push(await probe("home_html","/",homeCheck));
 if(analysis&&mode==="live"){
  let retryIndex;
  for(const [name,path] of analysisRoutes){
   if(name==="indicators")retryIndex=results.length;
   results.push(await probe(name,path,(d,h,now)=>analysisCheck(name,d,now)));
  }
  // Recheck only missing HTML after the remaining API probes. Never retry a provider.
  const first=results[retryIndex];
  if(first&&["missing_analysis","missing_ratio","missing_impact"].includes(first.code)){
   const second=await probe("indicators","/wall-street-indicators",(d,h,n)=>analysisCheck("indicators",d,n));
   results[retryIndex]=second.status==="error"?second:warn("indicators",first.code+"_then_"+second.code);
  }
 }
 const status=results.some(x=>x.status==="error")?"error":results.some(x=>x.status==="warning")?"warning":"ok";
 return {checkedAt:new Date(clock()).toISOString(),status,results};
}
export function summary(report){
 return ["# SilverToday market health",report.checkedAt+" UTC · "+report.status,"","| Resource | Status | Code | Quote age h | Cache age h | FX age d | Observations |","|---|---|---|---:|---:|---:|---:|",...report.results.map(x=>[x.resource,x.status,x.code,x.quoteAgeHours??"—",x.cacheAgeHours??"—",x.fxAgeDays??"—",x.observations??"—"].join(" | ").replace(/^/,"| ").concat(" |")),"","Old observations can be caused by market closures; warnings are not proof of upstream outage. No raw provider response or credentials are recorded.",""].join("\n");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await runMonitor({analysis:process.argv.includes("--analysis")});console.log(summary(report));
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary(report));
 for(const x of report.results)if(x.status!=="ok")console.log("::"+(x.status==="error"?"error":"warning")+"::"+x.resource+" "+x.code);
 if(report.status==="error")process.exitCode=1;
}
