// JP comparison: same observed UTC dates, no interpolation, reuse price engine.
import {normalizeDaily,summarize,sampleRows,positive} from "./multi-asset-v526.js";
import {jpyRates} from "./jp-metals-v539.js";
import {COMPARE_METALS,validSnapshot} from "./metal-comparison-v535.js";
export function buildJpComparison(raw,fx,currency,from,to,days,now){
 if(!["JPY","USD"].includes(currency))throw Error("invalid_currency");
 const daily=COMPARE_METALS.map(symbol=>validSnapshot(raw[symbol],symbol,now)?normalizeDaily(raw[symbol].rows,from,to).rows:[]);
 const statuses=COMPARE_METALS.map((symbol,i)=>{const rows=daily[i],p=summarize(rows.map(r=>({date:r.date,price:r.priceUsd})),from,to).period;const snapshot=raw[symbol];
  const saved=snapshot?.state==="saved"||snapshot?.cacheState==="stale";
  return {symbol,saved,fetchedAt:rows.length?snapshot.fetchedAt:null,available:rows.length>0,observations:rows.length,actualFrom:p.actualFrom,actualTo:p.actualTo,complete:p.complete}});
 const rates=currency==="JPY"&&validSnapshot(fx,"FX",now)?jpyRates(fx.rows):null,fxAvailable=currency==="USD"||!!rates?.size;
 const base={currency,days,requestedFrom:from,requestedTo:to,generatedAt:new Date(now).toISOString(),statuses,fxAvailable,fxSaved:currency==="JPY"&&fx?.state==="saved",fxFetchedAt:currency==="JPY"&&fxAvailable?fx.fetchedAt:null,period:null,assets:[],points:[],ranking:null};
 if(!fxAvailable||statuses.some(s=>!s.available))return {...base,state:"unavailable"};
 const maps=daily.map(rows=>new Map(rows.flatMap(r=>{const rate=rates?rates.get(r.date):1,price=r.priceUsd*rate;return positive(rate)&&positive(price)?[[r.date,price]]:[]})));
 const dates=[...maps[0].keys()].filter(d=>maps.every(m=>m.has(d))).sort();
 if(dates.length<2)return {...base,state:"unavailable"};
 const aligned=maps.map(m=>dates.map(date=>({date,price:m.get(date)}))),results=aligned.map(r=>summarize(r,from,to)),complete=results.every(r=>r.period.complete);
 const points=sampleRows(aligned[0],days).map(({date})=>({date,values:Object.fromEntries(COMPARE_METALS.map((s,i)=>[s,maps[i].get(date)/aligned[i][0].price*100]))}));
 if(points.some(p=>Object.values(p.values).some(v=>!positive(v))))return {...base,state:"unavailable"};
 const assets=COMPARE_METALS.map((symbol,i)=>({symbol,stats:complete?results[i].periodStats:null}));
 const ranking=complete?[...assets].sort((a,b)=>b.stats.returnPct-a.stats.returnPct).map(a=>a.symbol):null;
 return {...base,state:complete?"complete":"partial",period:results[0].period,assets,points,ranking};
}