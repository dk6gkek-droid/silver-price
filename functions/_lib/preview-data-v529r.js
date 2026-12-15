// V52.9R: isolate preview requests from production cache writes; one shared loader.
import {tagged,fromError,safeDiagnostic} from "./diagnostics-v529r2.js";
import {DAY,SYMBOLS,normalizeDaily,fxMap,isoDay} from "./multi-asset-v526.js";
const inflight=new Map(), recent=new Map(), MAX=7*DAY;
export function previewHost(context){
 try{const host=new URL(context.request.url).hostname.toLowerCase();
 return context.env?.MULTI_ASSET_PREVIEW_ENABLED==="1"&&/^[a-z0-9-]+\.silver-price\.pages\.dev$/.test(host)?host:null
 }catch{return null}
}
function key(host,name){return new Request("https://"+host+"/__edgecache/v529r-"+name)}
const legacyKey=name=>new Request("https://silver-today.com/__edgecache/"+name);
async function read(k){try{const r=await caches.default.match(k);return r?await r.json():null}catch{return null}}
async function write(k,d,seconds){try{await caches.default.put(k,Response.json(d,{headers:{"Cache-Control":"public,max-age="+seconds}}))}catch{}}
function valid(d,now,check){try{const t=Date.parse(d?.fetchedAt);return Number.isFinite(t)&&t<=now+600000&&now-t<=MAX&&check(d)}catch{return false}}
async function upstream(url,headers,timeout,source){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);
 try{let r;try{r=await fetch(url,{headers,signal:c.signal,redirect:"manual"})}catch{throw tagged(source,c.signal.aborted?"timeout":"network_error")};if(r.status>=300&&r.status<400)throw tagged(source,"redirect_blocked",r.status);if(!r.ok)throw tagged(source,"upstream_http",r.status);try{return await r.json()}catch{throw tagged(source,"invalid_json")}}finally{clearTimeout(timer)}
}
async function resource(context,name,legacy,check,load){
 const source=name.startsWith("history-")?"history":"fx";
 const host=previewHost(context);if(!host)throw Error("preview_disabled");
 const k=key(host,name),lock=key(host,name+"-cooldown"),id=host+"|"+name;
 if(inflight.has(id))return inflight.get(id);
 const job=(async()=>{
  const now=Date.now(),a=await read(k),b=legacy?await read(legacyKey(legacy)):null,mem=recent.get(id);
  const saved=[a,b,mem?.data].filter(x=>valid(x,now,check)).sort((x,y)=>Date.parse(y.fetchedAt)-Date.parse(x.fetchedAt))[0];
  if(saved&&now-Date.parse(saved.fetchedAt)<=DAY)return {...saved,cacheState:"fresh"};
  const cool=await read(lock);
  if((Number.isFinite(cool?.until)&&cool.until>now)||(mem?.until>now)){
   const d=safeDiagnostic(cool?.diagnostic??mem?.diagnostic??{source,code:"cooldown"});
   if(saved)return {...saved,cacheState:"stale",diagnostic:d};const e=tagged(d.source,d.code,d.upstreamStatus);throw e
  }
  // Edge cache lock is best effort, not an atomic global quota.
  await write(lock,{until:now+600000},600);
  try{
   const data=await load(now);if(!valid(data,Date.now(),check))throw tagged(source,source==="history"?"history_schema":"fx_schema");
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
export async function getPreviewRaw(symbol,context){
 if(!SYMBOLS.includes(symbol)||symbol==="HG"||!context.env?.GOLD_API_KEY)throw Error("invalid_symbol_or_key");
 const check=d=>d.symbol===symbol&&Array.isArray(d.rows)&&normalizeDaily(d.rows,"1900-01-01","2100-12-31").rows.length>=20;
 return resource(context,"history-"+symbol,"raw-"+symbol+"-8500-v36",check,async now=>{
  const u=new URL("https://api.gold-api.com/history"),end=Math.floor(Date.parse(isoDay(now)+"T00:00:00Z")/1000)-1;
  for(const [k,v] of Object.entries({symbol,startTimestamp:String(end-8500*86400+1),endTimestamp:String(end),groupBy:"day",aggregation:"avg",orderBy:"asc"}))u.searchParams.set(k,v);
  const rows=await upstream(u.toString(),{"x-api-key":context.env.GOLD_API_KEY,Accept:"application/json"},25000,"history");
  return {symbol,rows,fetchedAt:new Date().toISOString()}
 })
}
export async function getPreviewFx(context){
 const check=d=>Array.isArray(d.rows)&&fxMap(d.rows).size>=20;
 const d=await resource(context,"fx-krw","fx-usd-krw-jpy-v497",check,async now=>{
  const u=new URL("https://api.frankfurter.dev/v2/rates");
  for(const [k,v] of Object.entries({base:"USD",quotes:"KRW",from:isoDay(now-8507*DAY),to:isoDay(now-DAY)}))u.searchParams.set(k,v);
  const rows=await upstream(u.toString(),{Accept:"application/json"},20000,"fx");
  return {rows,fetchedAt:new Date().toISOString()}
 });
 return {...d,state:d.cacheState}
}
