// JP-001: independent JPY endpoint; never depends on the KRW API succeeding.
import {normalizeQuoteTime} from "./current.js";
import {getJpySpotFx,readLegacyJpy,legacyJpyFx,validJpyFx} from "../_lib/jp-metals-v539.js";
import {OZ,DAY,dayKey,positive} from "../_lib/market-series.js";
const HOUR=3600,MAX_AGE=4*DAY;
const key=()=>new Request("https://silver-today.com/__edgecache/current-jpy-v497");
const fail=(error,status)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
export function parseCurrentJpy(metal,fx,now=Date.now()){
 const rate=Array.isArray(fx)?fx.find(r=>r.base==="USD"&&r.quote==="JPY"):fx;
 if(rate?.base!=="USD"||rate?.quote!=="JPY")throw Error("unexpected FX pair");
 if(metal?.symbol!=null&&metal.symbol!=="XAG"||metal?.currency!=null&&metal.currency!=="USD")throw Error("unexpected metal");
 const xagUsd=Number(metal.price??metal.ask??metal.bid??metal.value),usdJpy=Number(rate.rate);
 const updatedAt=normalizeQuoteTime(metal.updatedAt??metal.timestamp),fxDate=dayKey(rate.date);
 if(!positive(xagUsd)||!positive(usdJpy)||!updatedAt||!fxDate)throw Error("missing quote");
 const age=now-Date.parse(updatedAt),fxAge=now-Date.parse(fxDate);
 if(age>MAX_AGE||age< -600000||fxAge>7*DAY||fxAge< -DAY)throw Error("outdated quote");
 const jpyPerGram=xagUsd*usdJpy/OZ;
 return {currency:"JPY",xagUsd,usdJpy,jpyPerGram,updatedAt,fxDate,fetchedAt:new Date(now).toISOString(),source:{silver:"Gold API",fx:"Frankfurter"},cachePolicy:"1 hour",status:"reference",basis:"International price converted to JPY; excludes taxes and dealer fees"};
}
function validSaved(d,now){
 return !!legacyJpyFx(d,now)&&d?.currency==="JPY"&&positive(d.xagUsd)&&positive(d.usdJpy)&&positive(d.jpyPerGram)&&Math.abs(d.jpyPerGram/(d.xagUsd*d.usdJpy/OZ)-1)<1e-8&&[d.updatedAt,d.fxDate,d.fetchedAt].every(v=>Number.isFinite(Date.parse(v)))&&now-Date.parse(d.updatedAt)<=MAX_AGE&&now-Date.parse(d.updatedAt)>=-600000&&now-Date.parse(d.fxDate)<=7*DAY&&now-Date.parse(d.fxDate)>=-DAY&&now-Date.parse(d.fetchedAt)<=2*DAY&&now-Date.parse(d.fetchedAt)>=-600000
}
// Keep the established legacy endpoint functional if its D1 binding is unavailable.
// Only an invalid-cache error permits the old CF-cached fallback; provider errors do not.
async function sharedFx(context){
 if(context.env.COPPER_DB){
  try{return await getJpySpotFx(context)}catch(e){if(e?.diagnostic?.code!=="invalid_cache")throw e}
 }
 const edge=legacyJpyFx(await readLegacyJpy());if(edge)return edge;
 const raw=await fetchJson("https://api.frankfurter.dev/v2/rate/USD/JPY",{headers:{Accept:"application/json"},cf:{cacheTtl:HOUR,cacheEverything:true}});
 const d={raw,fetchedAt:new Date().toISOString(),state:"fresh"};
 if(!validJpyFx(d))throw Error("invalid FX");return d;
}
async function fetchJson(url,options){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{const response=await fetch(url,{...options,signal:controller.signal});if(!response.ok)throw Error("upstream unavailable");return await response.json()}
 finally{clearTimeout(timer)}
}
export async function onRequestGet(context){
 if(!context.env.GOLD_API_KEY)return fail("quote_unconfigured",503);
 try{
  const [m,fx]=await Promise.all([
   fetchJson("https://api.gold-api.com/price/XAG",{headers:{"x-api-key":context.env.GOLD_API_KEY,Accept:"application/json"},cf:{cacheTtl:HOUR,cacheEverything:true}}),
   sharedFx(context)
  ]);
  const d={...parseCurrentJpy(m,fx.raw),fxFetchedAt:fx.fetchedAt,fxState:fx.state||"saved"};
  if(d.fxState==="saved"||Date.now()-Date.parse(d.fxFetchedAt)>HOUR*1000)d.status="saved";
  try{await caches.default.put(key(),new Response(JSON.stringify(d),{headers:{"Content-Type":"application/json","Cache-Control":"public,max-age=172800"}}))}catch{}
  return Response.json(d,{headers:{"Cache-Control":d.status==="saved"?"public,max-age=60,s-maxage=60":"public,max-age=3600,s-maxage=3600"}});
 }catch{
  try{const hit=await caches.default.match(key()),d=hit?await hit.json():null;if(validSaved(d,Date.now()))return Response.json({...d,status:"saved"},{headers:{"Cache-Control":"public,max-age=60,s-maxage=60"}})}catch{}
  return fail("jpy_reference_unavailable",502);
 }
}
