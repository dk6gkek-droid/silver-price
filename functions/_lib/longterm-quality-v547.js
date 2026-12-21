// V54.7 — strict common-day observations; never label a short response "20 years".
import {DAY,isoDay,normalizeDaily,summarize,sampleRows} from "./multi-asset-v526.js";
export const ANALYSIS_VERSION="v547";
export const RULES=Object.freeze({minCalendarCoverage:.60,maxBoundaryGap:7,maxGap:14,maxSavedAge:14*DAY});
export const CYCLES=Object.freeze([
 {id:"2004-2006",label:"2004~2006",start:"2004-06-30",end:"2006-06-29"},
 {id:"2015-2018",label:"2015~2018",start:"2015-12-17",end:"2018-12-20"},
 {id:"2022-2023",label:"2022~2023",start:"2022-03-17",end:"2023-07-27"}
]);
const pos=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const day=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&isoDay(Date.parse(d))===d;
const diff=(a,b)=>(Date.parse(a)-Date.parse(b))/DAY;
const age=(d,now,max)=>typeof d==="string"&&Number.isFinite(Date.parse(d))&&Date.parse(d)<=now+600000&&now-Date.parse(d)<=max;
export function requestedDates(now=Date.now()){
 const to=isoDay(now-DAY),from=isoDay(Date.parse(to)-8499*DAY);
 return {from,to};
}
export function normalizeHistory(raw,from,to){
 const n=normalizeDaily(raw,from,to);
 // Identical duplicates are harmless after deduplication. Conflicting observations or malformed
 // rows must not replace a previously good data set. No close/max-price substitution.
 if(n.quality.invalid||n.quality.conflictingDays)throw Error("history_invalid_rows");
 const rows=n.rows.map(r=>({date:r.date,price:r.priceUsd}));
 if(rows.length<2)throw Error("history_insufficient_rows");
 return {rows,quality:n.quality};
}
function periodOK(p){
 return !!p&&p.complete===true&&day(p.requestedFrom)&&day(p.requestedTo)&&day(p.actualFrom)&&day(p.actualTo)&&
  p.requestedFrom<=p.actualFrom&&p.actualFrom<p.actualTo&&p.actualTo<=p.requestedTo&&
  Number.isInteger(p.observations)&&p.observations>=Math.ceil((diff(p.requestedTo,p.requestedFrom)+1)*RULES.minCalendarCoverage)&&
  p.observations<=diff(p.actualTo,p.actualFrom)+1&&
  diff(p.actualFrom,p.requestedFrom)<=RULES.maxBoundaryGap&&diff(p.requestedTo,p.actualTo)<=RULES.maxBoundaryGap&&
  Number.isInteger(p.maxGapDays)&&p.maxGapDays>=1&&p.maxGapDays<=RULES.maxGap;
}
function makeRange(silver,gold,from,to){
 const gm=new Map(gold.map(r=>[r.date,r.price])),s=silver.filter(r=>r.date>=from&&r.date<=to&&gm.has(r.date));
 const g=s.map(r=>({date:r.date,price:gm.get(r.date)}));
 const sp=summarize(s,from,to).period,gp=summarize(g,from,to).period;
 if(!periodOK(sp)||!periodOK(gp))return null;
 const metric=rows=>{
  let peak=rows[0],worst={value:0,peakDate:peak.date,troughDate:peak.date,peakPrice:peak.price,troughPrice:peak.price};
  for(const r of rows){
   if(r.price>peak.price)peak=r;
   const value=(r.price/peak.price-1)*100;
   if(value<worst.value)worst={value,peakDate:peak.date,troughDate:r.date,peakPrice:peak.price,troughPrice:r.price};
  }
  return {change:(rows.at(-1).price/rows[0].price-1)*100,mdd:worst,start:rows[0],end:rows.at(-1)};
 };
 const sm=metric(s),gmv=metric(g),sample=sampleRows(s,diff(to,from)+1);
 const series=sample.map(r=>({date:r.date,silverIndex:r.price/s[0].price*100,goldIndex:gm.get(r.date)/g[0].price*100}));
 return {period:sp,silver:sm,gold:gmv,series};
}
export function buildAnalysis(silver,gold,now=Date.now()){
 const to=isoDay(now-DAY),metrics={},seriesByYears={};
 for(const y of [5,10,20]){
  const from=isoDay(Date.parse(to)-(Math.round(y*365.25)-1)*DAY);
  const r=makeRange(silver.rows,gold.rows,from,to);
  if(!r)throw Error("history_incomplete_"+y+"y");
  metrics[y]={silverReturn:r.silver.change,goldReturn:r.gold.change,silverMdd:r.silver.mdd,goldMdd:r.gold.mdd,period:r.period};
  seriesByYears[y]=r.series;
 }
 const cycles=CYCLES.map(c=>{
  const r=makeRange(silver.rows,gold.rows,c.start,c.end);
  if(!r)return {...c,period:null,silver:null,gold:null};
  const side=k=>({start:r[k].start,end:r[k].end,change:r[k].change,series:r.series.map(p=>({date:p.date,index:p[k+"Index"]}))});
  return {...c,period:r.period,silver:side("silver"),gold:side("gold")};
 });
 const data={version:ANALYSIS_VERSION,generatedAt:new Date(now).toISOString(),basis:"Gold API daily average XAG/USD and XAU/USD; matched UTC observation dates",
  cachePolicy:"validated shared snapshots; up to 14 days",quality:{silver:silver.quality,gold:gold.quality},metrics,comparison:seriesByYears[20],seriesByYears,cycles};
 if(!validAnalysis(data,now))throw Error("analysis_invalid");
 return data;
}
function validMdd(m,p){
 return m&&finite(m.value)&&m.value<=0&&m.value>-100&&day(m.peakDate)&&day(m.troughDate)&&p.actualFrom<=m.peakDate&&m.peakDate<=m.troughDate&&m.troughDate<=p.actualTo&&
  pos(m.peakPrice)&&pos(m.troughPrice)&&Math.abs((m.troughPrice/m.peakPrice-1)*100-m.value)<1e-7;
}
function validSeries(a,p,keys){
 return Array.isArray(a)&&a.length>=2&&a[0].date===p.actualFrom&&a.at(-1).date===p.actualTo&&keys.every(k=>Math.abs(a[0][k]-100)<1e-7)&&
 a.every((r,i)=>day(r.date)&&(!i||a[i-1].date<r.date)&&keys.every(k=>pos(r[k])));
}
const near=(a,b)=>Math.abs(a-b)<1e-6;
export function validAnalysis(d,now=Date.now()){
 if(d?.version!==ANALYSIS_VERSION||!age(d.generatedAt,now,RULES.maxSavedAge)||!Array.isArray(d.cycles)||d.cycles.length!==CYCLES.length)return false;
 const to=isoDay(Date.parse(d.generatedAt)-DAY);
 for(const y of [5,10,20]){
  const m=d.metrics?.[y],p=m?.period,s=d.seriesByYears?.[y],from=isoDay(Date.parse(to)-(Math.round(y*365.25)-1)*DAY);
  if(!periodOK(p)||p.requestedFrom!==from||p.requestedTo!==to||!finite(m.silverReturn)||!finite(m.goldReturn)||!validMdd(m.silverMdd,p)||!validMdd(m.goldMdd,p)||!validSeries(s,p,["silverIndex","goldIndex"])||!near(s.at(-1).silverIndex-100,m.silverReturn)||!near(s.at(-1).goldIndex-100,m.goldReturn))return false;
 }
 if(JSON.stringify(d.comparison)!==JSON.stringify(d.seriesByYears[20]))return false;
 return CYCLES.every((c,i)=>{
  const a=d.cycles[i];if(a?.id!==c.id||a.start!==c.start||a.end!==c.end)return false;
  if(a.period===null)return a.silver===null&&a.gold===null;
  const p=a.period;if(!periodOK(p)||p.requestedFrom!==c.start||p.requestedTo!==c.end)return false;
  return ["silver","gold"].every(k=>{const x=a[k];return x&&x.start?.date===p.actualFrom&&x.end?.date===p.actualTo&&pos(x.start.price)&&pos(x.end.price)&&finite(x.change)&&near((x.end.price/x.start.price-1)*100,x.change)&&validSeries(x.series,p,["index"])&&near(x.series.at(-1).index-100,x.change)});
 });
}
export const cycleCount=d=>d.cycles.filter(c=>c.period?.complete).length;
