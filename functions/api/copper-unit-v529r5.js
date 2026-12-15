// R5: separate diagnostic only; never relabel Gold API HG or change legacy data.
import {previewHost,getPreviewFx} from "../_lib/preview-data-v529r.js";
import {tagged,fromError} from "../_lib/diagnostics-v529r2.js";
import {fxMap,DAY,isoDay} from "../_lib/multi-asset-v526.js";
import {copperSpot,copperKrw,copperBars} from "../_lib/copper-unit-v529r5.js";
const jobs=new Map(),base="https://api.goldprice.dev";
const reply=(d,status=200)=>Response.json({version:"v529r5",...d},{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
async function read(key){try{const r=await caches.default.match(key);return r?await r.json():null}catch{return null}}
async function write(key,d,ttl){try{await caches.default.put(key,Response.json(d,{headers:{"Cache-Control":"public,max-age="+ttl}}))}catch{}}
async function get(path,source){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
 try{
  let r;try{r=await fetch(base+path,{headers:{Accept:"application/json"},redirect:"manual",signal:c.signal})}catch{throw tagged(source,c.signal.aborted?"timeout":"network_error")}
  if(r.status>=300&&r.status<400)throw tagged(source,"redirect_blocked",r.status);
  if(!r.ok)throw tagged(source,"upstream_http",r.status);
  try{const body=await r.text();if(body.length>65536)throw tagged(source,"body_too_large");return JSON.parse(body)}catch(e){if(e.diagnostic)throw e;throw tagged(source,"invalid_json")}
 }finally{clearTimeout(timer)}
}
async function run(context){
 const now=Date.now(),from=isoDay(now-7*DAY),to=isoDay(now-DAY);
 const spotRaw=await get("/v1/spot/HG-USD-SPOT","spot");
 let spot;try{spot=copperSpot(spotRaw,now)}catch{throw tagged("spot","quote_schema")}
 let rows;const p=new URLSearchParams({symbol:"HG-USD-SPOT",interval:"1d",from,to,limit:"8"});
 const raw=await get("/v1/bars?"+p,"history");
 try{rows=copperBars(raw,from,to)}catch{throw tagged("history","history_schema")}
 const fx=await getPreviewFx(context),rates=fxMap(fx.rows);
 const lastFx=[...rates].filter(([d])=>d<=isoDay(now)&&Date.parse(d)>=now-7*DAY).sort((a,b)=>a[0].localeCompare(b[0])).at(-1);
 const matched=rows.filter(r=>rates.has(r.date)).map(r=>({date:r.date,usdPerLb:r.usdPerLb,krw:copperKrw(r.usdPerLb,rates.get(r.date)),fxRate:rates.get(r.date)}));
 const converted=lastFx?copperKrw(spot.usdPerLb,lastFx[1]):null;
 const coverage=rows.length>=4&&matched.length>=4&&rows.at(-1)?.date>=isoDay(now-3*DAY);
 return {source:"goldprice.dev",sourceUrl:"https://goldprice.dev",nativeCurrency:"USD",nativeUnit:"pound",unitStatus:"documented_alternative",goldApiUnitStatus:"unverified",contractType:"spot",spot,fx:lastFx?{date:lastFx[0],usdKrw:lastFx[1],state:fx.state}:null,krw:converted,history:{basis:"closed daily close, not daily average",unit:"USD/lb",from,to,observations:rows.length,matchedObservations:matched.length,actualFrom:rows[0]?.date??null,actualTo:rows.at(-1)?.date??null,latestMatched:matched.at(-1)??null,coverage},status:coverage&&converted&&fx.state!=="stale"?"alternative_pass":"alternative_pending"};
}
export async function onRequestGet(context){
 const host=previewHost(context);if(!host)return reply({error:"preview_disabled"},404);
 if(new URL(context.request.url).search)return reply({error:"invalid_request"},400);
 const lock=new Request("https://"+host+"/__edgecache/copper-unit-v529r5-lock");
 if(jobs.has(host))return reply(await jobs.get(host));
 const job=(async()=>{
  const saved=await read(lock);if(saved?.until>Date.now())return saved.result;
  // Best-effort per-host cooldown. No credentials, retries or production writes.
  const inProgress={status:"alternative_pending",diagnostic:{source:"internal",code:"cooldown",upstreamStatus:null}};
  await write(lock,{until:Date.now()+600000,result:inProgress},600);
  let result;try{result=await run(context)}catch(e){result={status:"alternative_pending",diagnostic:fromError(e)}}
  const ttl=result.diagnostic?.upstreamStatus===429?3600:600;
  await write(lock,{until:Date.now()+ttl*1000,result},ttl);return result;
 })();
 jobs.set(host,job);try{return reply(await job)}finally{jobs.delete(host)}
}
