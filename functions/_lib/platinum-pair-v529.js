// V52.9: full daily matched observations before display sampling.
import {DAY,normalizeDaily,summarize} from "./multi-asset-v526.js";
export function compareGoldPlatinum(gold,pt,from,to,days){
 const g=normalizeDaily(gold,from,to),p=normalizeDaily(pt,from,to),gm=new Map(g.rows.map(r=>[r.date,r.priceUsd]));
 const rows=p.rows.filter(r=>gm.has(r.date)).map(r=>({date:r.date,goldUsd:gm.get(r.date),platinumUsd:r.priceUsd,ratioPct:r.priceUsd/gm.get(r.date)*100})).filter(r=>Number.isFinite(r.ratioPct)&&r.ratioPct>0);
 const goldStats=summarize(rows.map(r=>({date:r.date,price:r.goldUsd})),from,to),ptStats=summarize(rows.map(r=>({date:r.date,price:r.platinumUsd})),from,to);
 let latestDown=null,crossings=0,above=0;
 for(let i=0;i<rows.length;i++){
  const r=rows[i];if(r.ratioPct>100)above++;
  if(i&&rows[i-1].ratioPct>=100&&r.ratioPct<100&&(Date.parse(r.date)-Date.parse(rows[i-1].date))/DAY<=7){latestDown=r.date;crossings++}
 }
 const complete=goldStats.period.complete&&ptStats.period.complete,monthly=new Map();
 for(const r of rows)monthly.set(r.date.slice(0,7),r);
 const points=days<=370?[...rows]:[...monthly.values()];
 if(rows[0]&&points[0]?.date!==rows[0].date)points.unshift(rows[0]);
 return {period:goldStats.period,quality:{gold:g.quality,platinum:p.quality,goldDays:g.rows.length,platinumDays:p.rows.length,matchedDays:rows.length},latest:rows.at(-1)??null,stats:complete?{aboveGoldPct:above/rows.length*100,downCrossings:crossings,latestDownCrossDate:latestDown,goldReturnPct:goldStats.periodStats.returnPct,platinumReturnPct:ptStats.periodStats.returnPct}:null,points,sampling:days<=370?"daily":"last common observation per month plus first"};
}
