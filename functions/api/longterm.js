import {buildRatio} from "../_lib/gold-silver-ratio-v5513.js";
// V54.7: keep legacy history API / Japan cache untouched. Publish only validated common-date data.
import {DAY} from "../_lib/multi-asset-v526.js";
import {requestedDates,normalizeHistory,buildAnalysis,validAnalysis,cycleCount} from "../_lib/longterm-quality-v547.js";
import {readSnapshot,saveSnapshot} from "../_lib/silver-snapshot-v547.js";
const RAW_TTL=30*DAY,RETRY=5*60*1000;
const rawKey=(c,k)=>new Request(new URL("/__edgecache/"+k,c.request.url));
async function read(c,k){try{return await (await caches.default.match(rawKey(c,k)))?.json()||null}catch{return null}}
async function put(c,k,d,ttl){try{await caches.default.put(rawKey(c,k),new Response(JSON.stringify(d),{headers:{"Content-Type":"application/json","Cache-Control":"public,max-age="+Math.floor(ttl/1000)}}))}catch{}}
const fresh=(d,now,ms)=>typeof d?.fetchedAt==="string"&&Number.isFinite(Date.parse(d.fetchedAt))&&Date.parse(d.fetchedAt)<=now+600000&&now-Date.parse(d.fetchedAt)<=ms;
function checkedRaw(d,from,to,now,ttl){
 if(!fresh(d,now,ttl))return null;
 try{return normalizeHistory(d.rows,from,to)}catch{return null}
}
async function provider(symbol,context,from,to){
 const u=new URL("https://api.gold-api.com/history");
 for(const [k,v] of Object.entries({symbol,startTimestamp:String(Date.parse(from)/1000),endTimestamp:String(Date.parse(to)/1000+86399),groupBy:"day",aggregation:"avg",orderBy:"asc"}))u.searchParams.set(k,v);
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),25000);
 try{
  const r=await fetch(u.toString(),{headers:{"x-api-key":context.env.GOLD_API_KEY,Accept:"application/json"},signal:ctrl.signal});
  if(!r.ok)throw Error("history_upstream_"+r.status);
  return {rows:await r.json(),fetchedAt:new Date().toISOString()};
 }finally{clearTimeout(timer)}
}
async function getHistory(symbol,c,from,to,now,force=false){
 const ttl=symbol==="XAG"?DAY:2*DAY,k="raw-"+symbol+"-v547";
 if(!force){
  // Existing raw cache is a read-only seed; independently validate it on every use.
  for(const name of [k,"raw-"+symbol+"-8500-v36"]){
   const d=await read(c,name),n=checkedRaw(d,from,to,now,ttl);
   if(n)return {normalized:n,raw:d,needsStore:false};
  }
 }
 const raw=await provider(symbol,c,from,to);
 return {normalized:normalizeHistory(raw.rows,from,to),raw,needsStore:true};
}
// Distributed cooldown for API refresh only, never touched while rendering HTML.
// When D1 is missing/unavailable, the host-scoped edge cooldown is best effort.
async function claim(c,now){
 if(new URL(c.request.url).hostname==="silver-today.com"&&c.env?.COPPER_DB){
  try{
   const db=c.env.COPPER_DB,conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;
   const sql="INSERT INTO silver_refresh_v547(resource,until_at) VALUES('longterm',?1) ON CONFLICT(resource) DO UPDATE SET until_at=excluded.until_at WHERE silver_refresh_v547.until_at<=?2 RETURNING resource";
   const run=()=>conn.prepare(sql).bind(now+RETRY,now).first();
   let r;try{r=await run()}catch{await conn.prepare("CREATE TABLE IF NOT EXISTS silver_refresh_v547 (resource TEXT PRIMARY KEY CHECK(resource='longterm'), until_at INTEGER NOT NULL)").run();r=await run()}
   return !!r;
  }catch{}
 }
 const k="longterm-refresh-v547";if(await read(c,k))return false;
 await put(c,k,{at:now},RETRY);return true;
}
async function refresh(c,now,previous){
 const {from,to}=requestedDates(now);
 let [silver,gold]=await Promise.all([getHistory("XAG",c,from,to,now),getHistory("XAU",c,from,to,now)]);
 let result;
 try{result=buildAnalysis(silver.normalized,gold.normalized,now)}catch(e){
  // Re-fetch at most once per symbol, and only if the incomplete input came from an old cache.
  if(silver.needsStore&&gold.needsStore)throw e;
  [silver,gold]=await Promise.all([silver.needsStore?silver:getHistory("XAG",c,from,to,now,true),gold.needsStore?gold:getHistory("XAU",c,from,to,now,true)]);
  result=buildAnalysis(silver.normalized,gold.normalized,now);
 }
 if(previous&&(cycleCount(result)<cycleCount(previous)||result.metrics[20].period.actualTo<previous.metrics[20].period.actualTo))throw Error("history_regression");
 // Derived internal ratio shares the validated refresh, without another provider call.
 try{const ratio=buildRatio(silver.normalized,gold.normalized,now);if(ratio)result.ratioV5513=ratio}catch{}
 // Only publish raw cache once the full 5/10/20-year calculation passes.
 await Promise.all([silver.needsStore?put(c,"raw-XAG-v547",silver.raw,RAW_TTL):null,gold.needsStore?put(c,"raw-XAU-v547",gold.raw,RAW_TTL):null,saveSnapshot(c,"longterm",result,now)]);
 return result;
}
const response=({ratioV5513,...d},status)=>Response.json({...d,finalCache:status},{headers:{"Cache-Control":"public, max-age=3600, s-maxage=3600","X-Robots-Tag":"noindex, nofollow"}});
const unavailable=()=>Response.json({error:"longterm_analysis_unavailable"},{status:502,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
export async function onRequestGet(c){
 const now=Date.now(),saved=await readSnapshot(c,"longterm",now,true);
 if(saved&&now-Date.parse(saved.generatedAt)<=2*DAY)return response(saved,"fresh");
 if(!c.env?.GOLD_API_KEY)return saved?response(saved,"stale"):unavailable();
 if(saved){
  const update=(async()=>{if(await claim(c,now))await refresh(c,now,saved)})().catch(()=>null);
  if(c.waitUntil)c.waitUntil(update);else await update;
  return response(saved,"stale");
 }
 try{
  if(!await claim(c,now)){
   const latest=await readSnapshot(c,"longterm",now);
   return validAnalysis(latest,now)?response(latest,"fresh"):unavailable();
  }
  return response(await refresh(c,now,null),"miss");
 }catch{return unavailable()}
}
