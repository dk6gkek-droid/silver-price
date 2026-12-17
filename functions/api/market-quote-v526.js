// V52.9R2: public spot endpoint, safe diagnostics, same request headers as legacy if key is configured.
import {tagged,fromError} from "../_lib/diagnostics-v529r2.js";
import {previewHost} from "../_lib/preview-data-v529r.js";
import {DAY,SYMBOLS,parseQuote,parseFx,quoteView} from "../_lib/multi-asset-v526.js";
import {PRECIOUS} from "../_lib/release-config-v531.js";
import {sharedMetal} from "../_lib/metal-cache-v531.js";
const HOUR=3600000, inFlight=new Map(), hgCooldown=new Map();
const fail=(error,status,diagnostic=null)=>Response.json({version:"v526",error,...(diagnostic?{diagnostic}:{})},{status,headers:{"Cache-Control":"no-store"}});
async function json(url,source,headers={Accept:"application/json"}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  let r;try{r=await fetch(url,{headers,signal:ctrl.signal,redirect:"manual"})}catch{throw tagged(source,ctrl.signal.aborted?"timeout":"network_error")}
  if(r.status>=300&&r.status<400)throw tagged(source,"redirect_blocked",r.status);
  if(!r.ok)throw tagged(source,"upstream_http",r.status);
  try{return await r.json()}catch{throw tagged(source,ctrl.signal.aborted?"timeout":"invalid_json")}
 }finally{clearTimeout(timer)}
}
async function cached(host,name,loader,validate,now,source){
 const id=host+"|"+name;
 const key=new Request("https://"+host+"/__edgecache/multi-asset-v529r-"+name);
 let saved=null;
 try{
  const hit=await caches.default.match(key),d=hit?await hit.json():null,t=Date.parse(d?.fetchedAt);
  if(Number.isFinite(t)&&t<=now&&now-t<=2*DAY){validate(d.raw,now);saved=d}
 }catch{}
 if(saved&&now-Date.parse(saved.fetchedAt)<HOUR)return {...saved,state:"cached"};
 if(inFlight.has(id))return inFlight.get(id);
 const hg=name==="spot-HG",lock=new Request("https://"+host+"/__edgecache/multi-asset-v529r-HG-cooldown");
 const job=(async()=>{
  try{
   if(hg){let disk=null;try{const hit=await caches.default.match(lock);disk=hit?await hit.json():null}catch{}
    const cool=[disk,hgCooldown.get(id)].filter(x=>Number.isFinite(x?.until)&&x.until>now).sort((a,b)=>b.until-a.until)[0];
    if(cool){const e=tagged(cool.diagnostic?.source,cool.diagnostic?.code,cool.diagnostic?.upstreamStatus);if(saved)return {...saved,state:"saved",diagnostic:fromError(e)};e.cooldownActive=true;throw e}
   }
   const raw=await loader();try{validate(raw,now)}catch{throw tagged(source,source==="spot"?"quote_schema":"fx_schema")}
   const data={raw,fetchedAt:new Date().toISOString()};
   try{await caches.default.put(key,Response.json(data,{headers:{"Cache-Control":"public,max-age=172800"}}))}catch{}
   return {...data,state:"fresh"};
  }catch(e){const d=fromError(e);if(hg&&!e.cooldownActive){const ttl=d.upstreamStatus===429?3600:600,cool={until:Date.now()+ttl*1000,diagnostic:d};hgCooldown.set(id,cool);try{await caches.default.put(lock,Response.json(cool,{headers:{"Cache-Control":"public,max-age="+ttl}}))}catch{}}if(saved)return {...saved,state:"saved",diagnostic:d};throw e}
 })();
 inFlight.set(id,job);try{return await job}finally{inFlight.delete(id)}
}
export async function getPreciousSpot(context,symbol){
 if(!PRECIOUS.includes(symbol)||!context.env?.GOLD_API_KEY)throw tagged("spot","quote_schema");
 const headers={Accept:"application/json","x-api-key":context.env.GOLD_API_KEY};
 return sharedMetal(context.env.COPPER_DB,"spot-"+symbol,HOUR,(d,n)=>Number.isFinite(Date.parse(d.fetchedAt))&&Date.parse(d.fetchedAt)<=n+600000&&n-Date.parse(d.fetchedAt)<=2*DAY&&!!parseQuote(symbol,d.raw,n),async()=>({raw:await json("https://api.gold-api.com/price/"+symbol,"spot",headers),fetchedAt:new Date().toISOString()}));
}
export async function onRequestGet(context){
 const host=previewHost(context);
 if(!host)return fail("preview_disabled",404);
 const u=new URL(context.request.url),keys=[...u.searchParams.keys()],symbol=u.searchParams.get("symbol");
 if(keys.length!==1||keys[0]!=="symbol"||!PRECIOUS.includes(symbol))return fail("invalid_symbol",400);
 const now=Date.now();
 try{
  const shared=async(name,load,validate)=>sharedMetal(context.env.COPPER_DB,name,HOUR,(d,n)=>Number.isFinite(Date.parse(d.fetchedAt))&&Date.parse(d.fetchedAt)<=n+600000&&n-Date.parse(d.fetchedAt)<=2*DAY&&!!validate(d.raw,n),async()=>({raw:await load(),fetchedAt:new Date().toISOString()}));
  const q=await getPreciousSpot(context,symbol);
  let f=null,fxDiagnostic=null;
  if(symbol!=="HG")try{f=await shared("fx-usd-krw",()=>json("https://api.frankfurter.dev/v2/rate/USD/KRW","fx"),parseFx)}catch(e){fxDiagnostic=fromError(e)}
  const v=quoteView(parseQuote(symbol,q.raw,now),f?parseFx(f.raw,now):null);
  return Response.json({version:"v526",...v,source:{quote:"Gold API",fx:f?"Frankfurter":null},basis:"International USD reference price; KRW reference conversion excludes fees, taxes and dealer spreads; not domestic executed price",dataStatus:{quote:q.state,quoteFetchedAt:q.fetchedAt,fx:symbol==="HG"?"not_applicable":f?.state??"unavailable",fxFetchedAt:f?.fetchedAt??null,quoteDiagnostic:q.diagnostic??null,fxDiagnostic:f?.diagnostic??fxDiagnostic}}, {headers:{"Cache-Control":"private,no-store"}});
 }catch(e){return fail("reference_quote_unavailable",502,fromError(e))}
}
