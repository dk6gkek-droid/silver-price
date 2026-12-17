// V53.9.1: Japanese reference prices. Metal spot/history storage shared with Korean edition.
import {DAY,OZ,positive,num,dayKey,isoDay,parseQuote,normalizeDaily,summarize,sampleRows,windowDates} from "./multi-asset-v526.js";
import {sharedMetal} from "./metal-cache-v531.js";
import {requestFx} from "./fx-history-v529r4.js";
import {requestBoundedFx,bucketDays} from "./chart-fx-v5313.js";
import {tagged} from "./diagnostics-v529r2.js";
export const JP_METALS=Object.freeze({"gold-price":"XAU","platinum-price":"XPT","palladium-price":"XPD"});
export function recent(d,now,max){const t=Date.parse(d?.fetchedAt);return Number.isFinite(t)&&t<=now+600000&&now-t<=max}
export function parseJpy(raw,now=Date.now()){
 const r=Array.isArray(raw)?raw.find(x=>x?.base==="USD"&&x?.quote==="JPY"):raw,rate=num(r?.rate),date=dayKey(r?.date);
 if(r?.base!=="USD"||r?.quote!=="JPY"||!positive(rate)||!date||Date.parse(date)>now||now-Date.parse(date)>7*DAY)throw tagged("fx","fx_schema");
 return {rate,date};
}
export function jpyQuote(symbol,spot,fx,now=Date.now()){
 if(!Object.values(JP_METALS).includes(symbol)||!recent(spot,now,2*DAY))throw tagged("spot","quote_schema");
 const q=parseQuote(symbol,spot.raw,now);let f=null;try{if(recent(fx,now,2*DAY))f=parseJpy(fx.raw,now)}catch{}
 const g=f?q.priceUsd*f.rate/OZ:null;
 return {version:"jp539",...q,quoteFetchedAt:spot.fetchedAt,quoteState:spot.state||"saved",fx:f?{usdJpy:f.rate,date:f.date}:null,jpy:positive(g)?{perGram:g,per100g:g*100,perKg:g*1000,perTroyOz:g*OZ}:null,fxState:f?(fx.state||"saved"):"unavailable"};
}
export async function getJpySpotFx(c){
 return sharedMetal(c.env.COPPER_DB,"fx-usd-jpy",3600000,(d,n)=>recent(d,n,2*DAY)&&!!parseJpy(d.raw,n),async()=>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
  try{const r=await fetch("https://api.frankfurter.dev/v2/rate/USD/JPY",{headers:{Accept:"application/json"},signal:ctrl.signal,redirect:"manual"});if(!r.ok)throw tagged("fx","upstream_http",r.status);return {raw:await r.json(),fetchedAt:new Date().toISOString()}}finally{clearTimeout(timer)}
 });
}
export function jpyRates(raw){
 const m=new Map(),bad=new Set();for(const r of Array.isArray(raw)?raw:[]){const d=dayKey(r?.date),v=num(r?.rate);if(r?.base!=="USD"||r?.quote!=="JPY"||!d||!positive(v))continue;if(m.has(d)&&m.get(d)!==v)bad.add(d);else m.set(d,v)}for(const d of bad)m.delete(d);return m
}
const canonical=m=>[...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,rate])=>({date,base:"USD",quote:"JPY",rate}));
function covered(d,now,days){if(!recent(d,now,7*DAY))return false;const {from,to}=windowDates(days,now);return summarize(canonical(jpyRates(d.rows)).filter(r=>r.date>=from&&r.date<=to).map(r=>({date:r.date,price:r.rate})),from,to).period.complete}
export async function refreshJpy(now,days,saved,request=(a,b)=>requestFx(a,b,"JPY")){
 const {from,to}=windowDates(days,now),padding=isoDay(Date.parse(from)-35*DAY),old=jpyRates(saved?.rows),last=[...old.keys()].filter(d=>d<=to).sort().at(-1);
 const incremental=!!last&&covered(saved,now,days),start=incremental?isoDay(Math.max(Date.parse(padding),Date.parse(last)-34*DAY)):padding;
 const incoming=await requestBoundedFx(start,to,request),merged=new Map(incremental?[...old].filter(([d])=>d>=padding&&d<=to):[]);
 for(const [d,v] of incoming){if(d>=start&&d<=to)merged.set(d,v)}
 for(const d of old.keys())if(d>=padding&&d<=to&&!merged.has(d)||incremental&&d>=start&&d<=to&&!incoming.has(d))throw tagged("fx","fx_schema");
 const result={rows:canonical(merged),fetchedAt:new Date(now).toISOString()};if(!covered(result,now,days))throw tagged("fx","fx_schema");return result;
}
export async function getJpyHistory(c,days){const bucket=bucketDays(days);return sharedMetal(c.env.COPPER_DB,"fx-jpy-history-"+bucket,DAY,(d,n)=>covered(d,n,bucket),saved=>refreshJpy(Date.now(),bucket,saved))}
export function jpyHistory(symbol,raw,fx,currency,days,now=Date.now()){
 if(!Object.values(JP_METALS).includes(symbol)||raw?.symbol!==symbol||!recent(raw,now,7*DAY)||!["JPY","USD"].includes(currency))throw tagged("history","invalid_cache");
 if(currency==="JPY"&&!recent(fx,now,7*DAY))throw tagged("fx","invalid_cache");
 const {from,to}=windowDates(days,now),rates=currency==="JPY"?jpyRates(fx.rows):null,rows=[];
 for(const r of normalizeDaily(raw.rows,from,to).rows){const rate=rates?rates.get(r.date):1,price=r.priceUsd*rate/(currency==="JPY"?OZ:1);if(positive(rate)&&positive(price))rows.push({date:r.date,price})}
 const stat=summarize(rows,from,to);
 return {version:"jp539",symbol,currency,days,unit:currency==="JPY"?"JPY/g":"USD/oz",period:stat.period,stats:stat.periodStats,points:sampleRows(rows,days),quoteFetchedAt:raw.fetchedAt,fxFetchedAt:rates?fx.fetchedAt:null};
}
export async function readJpQuote(c,symbol,now=Date.now()){
 try{const db=c.env.COPPER_DB,[s,f]=await Promise.all([db.prepare("SELECT payload FROM metal_cache_v531 WHERE resource=?1").bind("spot-"+symbol).first(),(async()=>{try{return await db.prepare("SELECT payload FROM metal_jpy_cache_v539 WHERE resource=?1").bind("fx-usd-jpy").first()}catch{return null}})()]);return jpyQuote(symbol,JSON.parse(s?.payload||"null"),JSON.parse(f?.payload||"null"),now)}catch{return null}
}
export function jpQuoteText(d){
 const yen=n=>positive(n)?n.toLocaleString("ja-JP",{maximumFractionDigits:2})+"円":"—";
 if(!d)return {};
 return {"jm-gram":yen(d.jpy?.perGram),"jm-100g":yen(d.jpy?.per100g),"jm-kg":yen(d.jpy?.perKg),"jm-usd":"$"+d.priceUsd.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),"jm-fx":d.fx?d.fx.usdJpy.toLocaleString("ja-JP",{maximumFractionDigits:4}):"—","jm-time":"価格基準 "+new Date(d.updatedAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})+" JST"+(d.fx?" ・為替基準日 "+d.fx.date:" ・為替未確認"),"jm-status":"保存参考価格"+(d.jpy?"":" ・円換算不可")};
}
export async function applyJpQuote(rw,c,symbol){
 const d=await readJpQuote(c,symbol);if(!d)return rw;
 rw.on("#jp-metal-quote",{element(e){e.setAttribute("data-quote",JSON.stringify(d))}});
 for(const [id,value] of Object.entries(jpQuoteText(d)))rw.on("#"+id,{element(e){e.setInnerContent(value)}});
 return rw;
}
