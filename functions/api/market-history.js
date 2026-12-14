// 010: derived, date-aligned price series. Legacy USD history remains untouched.
import {getRaw} from "./history.js";
import {DAY,normalizeFx,combine,analyze} from "../_lib/market-series.js";
const TTL=86400,MAX_STALE=7*DAY,RAW_DAYS=8500;
const key=()=>new Request("https://silver-today.com/__edgecache/fx-usd-krw-jpy-v497");
const date=t=>new Date(t).toISOString().slice(0,10);
const positive=x=>Number.isFinite(x)&&x>0;
let inFlight=null;
async function readFx(){
 try{const r=await caches.default.match(key());const d=r?await r.json():null;
  const t=Date.parse(d?.fetchedAt||"");
  if(!d||!Array.isArray(d.rows)||!Number.isFinite(t)||t>Date.now()+600000||Date.now()-t>MAX_STALE)return null;
  return d
 }catch{return null}
}
async function refreshFx(){
 if(inFlight)return inFlight;
 inFlight=(async()=>{
  const u=new URL("https://api.frankfurter.dev/v2/rates");
  u.searchParams.set("base","USD");u.searchParams.set("quotes","KRW,JPY");
  u.searchParams.set("from",date(Date.now()-(RAW_DAYS+7)*DAY));
  u.searchParams.set("to",date(Date.now()-DAY));
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
  try{
   const r=await fetch(u.toString(),{signal:ctrl.signal,headers:{Accept:"application/json"},cf:{cacheEverything:true,cacheTtl:TTL}});
   if(!r.ok)throw Error("fx provider unavailable");
   const rows=normalizeFx(await r.json());
   for(const c of ["KRW","JPY"])if(rows.filter(x=>x.quote===c).length<20)throw Error("fx observations insufficient");
   const payload={fetchedAt:new Date().toISOString(),rows};
   try{await caches.default.put(key(),new Response(JSON.stringify(payload),{headers:{"Content-Type":"application/json","Cache-Control":"public,max-age=604800"}}))}catch{}
   return payload
  }finally{clearTimeout(timer)}
 })();
 try{return await inFlight}finally{inFlight=null}
}
export async function fxData(){
 const saved=await readFx();
 if(saved&&Date.now()-Date.parse(saved.fetchedAt)<=DAY)return {...saved,state:"fresh"};
 try{return {...await refreshFx(),state:"refreshed"}}catch(e){if(saved)return {...saved,state:"stale"};throw e}
}
const headers={"Cache-Control":"public,max-age=3600,s-maxage=3600"};
const fail=(error,status)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
export async function onRequestGet(context){
 const u=new URL(context.request.url),currency=(u.searchParams.get("currency")||"KRW").toUpperCase(),days=Number(u.searchParams.get("days")||365);
 if(!["USD","KRW","JPY"].includes(currency)||![30,90,365,1826,3652,7305].includes(days))return fail("invalid_currency_or_period",400);
 if(!context.env.GOLD_API_KEY)return fail("history_unconfigured",503);
 try{
  const to=date(Date.now()-DAY),from=date(Date.parse(to)-(days-1)*DAY);
  const [raw,fx]=await Promise.all([getRaw("XAG",context.env,context,TTL),currency==="USD"?Promise.resolve({rows:[],state:"not_required",fetchedAt:null}):fxData()]);
  if(!raw?.rows?.length)throw Error("metal history unavailable");
  const data=combine(raw.rows,fx.rows,currency,from,to);
  const result=analyze(data,from,to,days);
  return Response.json({version:"v497",currency,unit:"per gram",basis:"Gold API daily average USD per troy ounce, Frankfurter USD reference rate on the same UTC calendar date; no forward fill",generatedAt:new Date().toISOString(),source:{metal:"Gold API",fx:currency==="USD"?null:"Frankfurter"},dataStatus:{metal:raw.cacheState||"miss",metalFetchedAt:raw.fetchedAt||null,fx:fx.state,fxFetchedAt:fx.fetchedAt},...result},{headers});
 }catch{return fail("matched_history_unavailable",502)}
}
