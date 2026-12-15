// V52.6 opt-in preview, no API key needed for public spot quotes.
import {previewHost} from "../_lib/preview-data-v529r.js";
import {DAY,SYMBOLS,parseQuote,parseFx,quoteView} from "../_lib/multi-asset-v526.js";
const HOUR=3600000, inFlight=new Map();
const fail=(error,status)=>Response.json({version:"v526",error},{status,headers:{"Cache-Control":"no-store"}});
async function json(url){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const r=await fetch(url,{headers:{Accept:"application/json"},signal:ctrl.signal,redirect:"error"});
  if(!r.ok)throw Error("upstream_failed");
  return await r.json();
 }finally{clearTimeout(timer)}
}
async function cached(host,name,loader,validate,now){
 const id=host+"|"+name;
 const key=new Request("https://"+host+"/__edgecache/multi-asset-v529r-"+name);
 let saved=null;
 try{
  const hit=await caches.default.match(key),d=hit?await hit.json():null,t=Date.parse(d?.fetchedAt);
  if(Number.isFinite(t)&&t<=now&&now-t<=2*DAY){validate(d.raw,now);saved=d}
 }catch{}
 if(saved&&now-Date.parse(saved.fetchedAt)<HOUR)return {...saved,state:"cached"};
 if(inFlight.has(id))return inFlight.get(id);
 const job=(async()=>{
  try{
   const raw=await loader();validate(raw,now);
   const data={raw,fetchedAt:new Date().toISOString()};
   try{await caches.default.put(key,Response.json(data,{headers:{"Cache-Control":"public,max-age=172800"}}))}catch{}
   return {...data,state:"fresh"};
  }catch(e){if(saved)return {...saved,state:"saved"};throw e}
 })();
 inFlight.set(id,job);try{return await job}finally{inFlight.delete(id)}
}
export async function onRequestGet(context){
 const host=previewHost(context);
 if(!host)return fail("preview_disabled",404);
 const u=new URL(context.request.url),keys=[...u.searchParams.keys()],symbol=u.searchParams.get("symbol");
 if(keys.length!==1||keys[0]!=="symbol"||!SYMBOLS.includes(symbol))return fail("invalid_symbol",400);
 const now=Date.now();
 try{
  const q=await cached(host,"spot-"+symbol,()=>json("https://api.gold-api.com/price/"+symbol),(r,n)=>parseQuote(symbol,r,n),now);
  let f=null;
  if(symbol!=="HG")try{f=await cached(host,"fx-usd-krw",()=>json("https://api.frankfurter.dev/v2/rate/USD/KRW"),parseFx,now)}catch{}
  const v=quoteView(parseQuote(symbol,q.raw,now),f?parseFx(f.raw,now):null);
  return Response.json({version:"v526",...v,source:{quote:"Gold API",fx:f?"Frankfurter":null},basis:"International USD reference price; KRW reference conversion excludes fees, taxes and dealer spreads; not domestic executed price",dataStatus:{quote:q.state,quoteFetchedAt:q.fetchedAt,fx:symbol==="HG"?"not_applicable":f?.state??"unavailable",fxFetchedAt:f?.fetchedAt??null}}, {headers:{"Cache-Control":"private,no-store"}});
 }catch{return fail("reference_quote_unavailable",502)}
}
