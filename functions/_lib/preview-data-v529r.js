// V52.9R: isolate preview requests from production cache writes; one shared loader.
import {tagged,fromError,safeDiagnostic} from "./diagnostics-v529r2.js";
import {refreshFxHistory,fxCoverage} from "./fx-history-v529r4.js";
import {DAY,SYMBOLS,normalizeDaily,fxMap,isoDay,summarize} from "./multi-asset-v526.js";
import {assetHost,PRECIOUS} from "./release-config-v531.js";
import {sharedMetal} from "./metal-cache-v531.js";
const inflight=new Map(), recent=new Map(), MAX=7*DAY;
export function previewHost(context){return assetHost(context)}
function key(host,name){return new Request("https://"+host+"/__edgecache/v529r-"+name)}
const legacyKey=name=>new Request("https://silver-today.com/__edgecache/"+name);
async function read(k){try{const r=await caches.default.match(k);return r?await r.json():null}catch{return null}}
async function write(k,d,seconds){try{await caches.default.put(k,Response.json(d,{headers:{"Cache-Control":"public,max-age="+seconds}}))}catch{}}
function valid(d,now,check){try{const t=Date.parse(d?.fetchedAt);return Number.isFinite(t)&&t<=now+600000&&now-t<=MAX&&check(d)}catch{return false}}
async function upstream(url,headers,timeout,source){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);
 try{let r;try{r=await fetch(url,{headers,signal:c.signal,redirect:"manual"})}catch{throw tagged(source,c.signal.aborted?"timeout":"network_error")};if(r.status>=300&&r.status<400)throw tagged(source,"redirect_blocked",r.status);if(!r.ok)throw tagged(source,"upstream_http",r.status);try{return await r.json()}catch{throw tagged(source,c.signal.aborted?"timeout":"invalid_json")}}finally{clearTimeout(timer)}
}
async function resource(context,name,legacy,check,load,options={}){
 const source=name.startsWith("history-")?"history":"fx";
 const host=previewHost(context);if(!host)throw Error("preview_disabled");
 const k=key(host,name),lock=key(host,name+"-cooldown"),id=host+"|"+name;
 if(inflight.has(id))return inflight.get(id);
 const job=(async()=>{
  const now=Date.now(),a=await read(k),b=legacy?await read(legacyKey(legacy)):null,mem=recent.get(id),seed=options.seed?await read(key(host,options.seed)):null;
  const saved=[a,b,seed,mem?.data].filter(x=>valid(x,now,check)).sort((x,y)=>Date.parse(y.fetchedAt)-Date.parse(x.fetchedAt))[0];
  const fresh=options.ownFresh?[a,mem?.data].filter(x=>valid(x,now,check)&&x.refreshMode&&fxCoverage(x.rows,now).complete).sort((x,y)=>Date.parse(y.fetchedAt)-Date.parse(x.fetchedAt))[0]:saved;
  if(fresh&&now-Date.parse(fresh.fetchedAt)<=DAY)return {...fresh,cacheState:"fresh"};
  const cool=await read(lock);
  if((Number.isFinite(cool?.until)&&cool.until>now)||(mem?.until>now)){
   const d=safeDiagnostic(cool?.diagnostic??mem?.diagnostic??{source,code:"cooldown"});
   if(saved)return {...saved,cacheState:"stale",diagnostic:d};const e=tagged(d.source,d.code,d.upstreamStatus);throw e
  }
  // Edge cache lock is best effort, not an atomic global quota.
  await write(lock,{until:now+600000},600);
  try{
   const data=await load(now,saved);if(!valid(data,Date.now(),check))throw tagged(source,source==="history"?"history_schema":"fx_schema");
   await write(k,data,604800);recent.set(id,{data,until:0});
   return {...data,cacheState:"refreshed"}
  }catch(e){
   const diagnostic=fromError(e),ttl=diagnostic.upstreamStatus===429?3600:600,until=Date.now()+ttl*1000;
   await write(lock,{until,diagnostic},ttl);recent.set(id,{data:saved||null,until,diagnostic});
   if(saved)return {...saved,cacheState:"stale",diagnostic};throw tagged(diagnostic.source,diagnostic.code,diagnostic.upstreamStatus)
  }
 })();
 inflight.set(id,job);try{return await job}finally{if(inflight.get(id)===job)inflight.delete(id)}
}
export async function getPreviewRaw(symbol,context,days=7305){
 if(!PRECIOUS.includes(symbol)||!context.env?.GOLD_API_KEY||!previewHost(context))throw Error("invalid_symbol_or_key");
 const short=symbol==="XPT"&&[30,90,365].includes(days);
 const check=d=>d.symbol===symbol&&Array.isArray(d.rows)&&normalizeDaily(d.rows,"1900-01-01","2100-12-31").rows.length>=20;
 // Reuse a recent valid long platinum snapshot before making any short request.
 // Read-only lookup; do not initiate the 8500-day fetch for short charts.
 if(short){
  let old=null;try{const db=context.env.COPPER_DB,conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;old=await conn.prepare("SELECT payload,due,diagnostic FROM metal_cache_v531 WHERE resource=?1").bind("history-XPT").first()}catch{}
  let saved=null,diag=null;try{saved=JSON.parse(old?.payload)}catch{}try{diag=JSON.parse(old?.diagnostic)}catch{}
  const now=Date.now(),to=isoDay(now-DAY),from=isoDay(Date.parse(to)-364*DAY);
  if(valid(saved,now,check)&&now-Date.parse(saved.fetchedAt)<=DAY&&summarize(normalizeDaily(saved.rows,from,to).rows.map(r=>({date:r.date,price:r.priceUsd})),from,to).period.complete)return {...saved,cacheState:"fresh",diagnostic:null};
  // Respect a previous upstream 429 instead of bypassing it using a different cache.
  if(old?.due>now&&diag?.upstreamStatus===429)throw tagged("history","upstream_http",429);
 }
 const d=await sharedMetal(context.env.COPPER_DB,short?"history-XPT-365":"history-"+symbol,DAY,(d,now)=>valid(d,now,check),async()=>{
  const now=Date.now();
  const u=new URL("https://api.gold-api.com/history"),end=Math.floor(Date.parse(isoDay(now)+"T00:00:00Z")/1000)-1;
  for(const [k,v] of Object.entries({symbol,startTimestamp:String(end-(short?400:8500)*86400+1),endTimestamp:String(end),groupBy:"day",aggregation:"avg",orderBy:"asc"}))u.searchParams.set(k,v);
  const rows=await upstream(u.toString(),{"x-api-key":context.env.GOLD_API_KEY,Accept:"application/json"},25000,"history");
  const normalized=normalizeDaily(rows,isoDay((end-(short?400:8500)*86400+1)*1000),isoDay(end*1000));
  return {symbol,rows:normalized.rows.map(r=>({day:r.date,avg_price:r.priceUsd})),fetchedAt:new Date().toISOString()}
 });return {...d,cacheState:d.state==="saved"?"stale":d.state==="fresh"?"refreshed":"fresh"}
}
export async function getPreviewFx(context){
 const check=d=>Array.isArray(d.rows)&&fxMap(d.rows).size>=20;
 // Separate v4 refresh cache; old preview and production caches are read-only seeds/fallbacks.
 const d=await resource(context,"fx-krw-r4","fx-usd-krw-jpy-v497",check,refreshFxHistory,{seed:"fx-krw",ownFresh:true});
 return {...d,state:d.cacheState};
}
