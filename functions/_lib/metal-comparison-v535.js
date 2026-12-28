// V53.5: align all four metals on actual common dates before computing statistics.
import {DAY,localSeries,fxMap,summarize,positive,sampleRows} from "./multi-asset-v526.js";
export const COMPARE_METALS=Object.freeze(["XAG","XAU","XPT","XPD"]);
export function validSnapshot(s,symbol,now){
 const t=Date.parse(s?.fetchedAt);
 return (symbol==="FX"||s?.symbol===symbol)&&Array.isArray(s?.rows)&&Number.isFinite(t)&&t<=now+600000&&now-t<=7*DAY;
}
export function buildComparison(raw,fx,currency,from,to,days,now){
 const daily={};
 const statuses=COMPARE_METALS.map(symbol=>{
  const d=raw[symbol],valid=validSnapshot(d,symbol,now),s=valid?localSeries(symbol,d.rows,[],"USD",from,to):null;
  daily[symbol]=s?.rows;
  const p=s?summarize(s.rows,from,to).period:null;
  return {symbol,available:!!s?.rows.length,fetchedAt:valid?d.fetchedAt:null,observations:s?.rows.length||0,actualFrom:p?.actualFrom??null,actualTo:p?.actualTo??null,complete:p?.complete??false};
 });
 const fxAvailable=currency==="USD"||validSnapshot(fx,"FX",now);
 const base={currency,days,requestedFrom:from,requestedTo:to,generatedAt:new Date(now).toISOString(),statuses,fxAvailable,fxFetchedAt:currency==="KRW"&&fxAvailable?fx.fetchedAt:null,period:null,assets:[],points:[],ranking:null};
 if(statuses.some(s=>!s.available)||!fxAvailable)return {...base,state:"unavailable"};
 const rates=currency==="KRW"?fxMap(fx.rows):null;
 const maps=COMPARE_METALS.map(symbol=>{
  const prices=new Map();
  for(const r of daily[symbol]){
   const value=r.price*(rates?rates.get(r.date):1);
   if(positive(value))prices.set(r.date,value);
  }
  return prices;
 });
 const dates=[...maps[0].keys()].filter(d=>maps.every(m=>m.has(d))).sort();
 if(dates.length<2)return {...base,state:"unavailable"};
 const aligned=maps.map((s,i)=>dates.map(date=>({date,price:maps[i].get(date)}))),results=aligned.map(r=>summarize(r,from,to)),complete=results.every(r=>r.period.complete);
 const points=sampleRows(aligned[0],days).map(({date})=>({date,values:Object.fromEntries(COMPARE_METALS.map((sym,i)=>[sym,maps[i].get(date)/aligned[i][0].price*100]))}));
 if(points.some(p=>Object.values(p.values).some(v=>!positive(v))))return {...base,state:"unavailable"};
 const assets=COMPARE_METALS.map((symbol,i)=>({symbol,stats:complete?results[i].periodStats:null}));
 const ranking=complete?[...assets].sort((a,b)=>b.stats.returnPct-a.stats.returnPct).map(a=>a.symbol):null;
 return {...base,state:complete?"complete":"partial",period:results[0].period,assets,points,ranking};
}