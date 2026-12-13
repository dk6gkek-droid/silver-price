// 010: common reference-price history for KRW / JPY / USD. No interpolation or future FX.
export const OZ=31.1034768;
export const DAY=86400000;
export const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
export function dayKey(v){
 if(v==null||v==="")return null;
 if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)){
  const t=Date.parse(v);return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?v:null;
 }
 const n=typeof v==="number"||/^\d+$/.test(String(v))?Number(v):Date.parse(v);
 const t=n<1e12?n*1000:n;
 return Number.isFinite(t)&&t>0&&t<8640000000000000?new Date(t).toISOString().slice(0,10):null;
}
export function normalizeMetal(rows){
 const map=new Map(),conflicts=new Set();
 for(const r of Array.isArray(rows)?rows:[]){
  const date=dayKey(r.day??r.date??r.timestamp??r.time??r.__date);
  // Only daily average data; do not silently substitute daily high.
  const p=Number(r.avg_price??r.price);
  if(!date||!positive(p))continue;
  if(map.has(date)&&map.get(date)!==p)conflicts.add(date);
  else map.set(date,p);
 }
 for(const d of conflicts)map.delete(d);
 return [...map].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,xagUsd])=>({date,xagUsd}));
}
export function normalizeFx(rows){
 const map=new Map(),conflicts=new Set();
 for(const r of Array.isArray(rows)?rows:[]){
  const date=dayKey(r.date),rate=Number(r.rate);
  if(!date||r.base!=="USD"||!["KRW","JPY"].includes(r.quote)||!positive(rate))continue;
  const k=date+"|"+r.quote;
  if(map.has(k)&&map.get(k).rate!==rate)conflicts.add(k);
  else map.set(k,{date,base:"USD",quote:r.quote,rate});
 }
 for(const k of conflicts)map.delete(k);
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.quote.localeCompare(b.quote));
}
export function combine(metal,fx,currency,from,to){
 if(!["USD","KRW","JPY"].includes(currency))throw Error("unsupported currency");
 const prices=normalizeMetal(metal).filter(r=>r.date>=from&&r.date<=to);
 const rates=new Map(normalizeFx(fx).filter(r=>r.quote===currency).map(r=>[r.date,r.rate]));
 const rows=[];let missingFx=0;
 for(const p of prices){
  const rate=currency==="USD"?1:rates.get(p.date);
  if(!positive(rate)){missingFx++;continue}
  rows.push({date:p.date,usdPerOz:p.xagUsd,fxDate:currency==="USD"?null:p.date,fxRate:rate,perGram:p.xagUsd*rate/OZ});
 }
 return {rows,metalDays:prices.length,missingFx};
}
const round=n=>Math.round(n*1e8)/1e8;
export function analyze(data,from,to,days){
 const a=data.rows,first=a[0],last=a.at(-1);
 if(!first||a.length<2)throw Error("insufficient matched observations");
 const span=Math.round((Date.parse(last.date)-Date.parse(first.date))/DAY);
 const startGap=Math.round((Date.parse(first.date)-Date.parse(from))/DAY);
 const endGap=Math.round((Date.parse(to)-Date.parse(last.date))/DAY);
 let maxGap=0,peak=first,worst={pct:0,peakDate:first.date,troughDate:first.date};
 for(let i=0;i<a.length;i++){
  const r=a[i];if(i)maxGap=Math.max(maxGap,(Date.parse(r.date)-Date.parse(a[i-1].date))/DAY);
  if(r.perGram>peak.perGram)peak=r;
  const dd=(r.perGram/peak.perGram-1)*100;
  if(dd<worst.pct)worst={pct:dd,peakDate:peak.date,troughDate:r.date};
 }
 const minRows=Math.max(2,Math.floor(days*.55));
 const complete=startGap<=7&&endGap<=7&&span>=days-15&&a.length>=minRows&&maxGap<=14;
 const change=(last.perGram/first.perGram-1)*100;
 const monthly=new Map();
 for(const r of a)monthly.set(r.date.slice(0,7),r);
 const sampled=days<=370?a:[...monthly.values()];
 if(sampled[0]?.date!==first.date)sampled.unshift(first);
 const point=r=>({date:r.date,perGram:round(r.perGram)});
 const prev=a.at(-2),usdChange=last.usdPerOz/prev.usdPerOz-1,fxChange=last.fxRate/prev.fxRate-1;
 return {
  period:{requestedFrom:from,requestedTo:to,actualFrom:first.date,actualTo:last.date,observations:a.length,metalObservations:data.metalDays,missingFx:data.missingFx,maxGapDays:maxGap,complete},
  stats:{observedReturnPct:round(change),periodReturnPct:complete?round(change):null,observedMddPct:round(worst.pct),periodMddPct:complete?round(worst.pct):null,peakDate:worst.peakDate,troughDate:worst.troughDate},
  latestComparison:{from:prev.date,to:last.date,usdChangePct:round(usdChange*100),fxChangePct:round(fxChange*100),localChangePct:round(((1+usdChange)*(1+fxChange)-1)*100)},
  sampling:days<=370?"daily":"last matched observation per month plus first observation",points:sampled.map(point)
 };
}
