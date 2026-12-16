// V53.1.3: bounded, shared historical FX for precious metal charts only.
import {DAY,isoDay,fxMap,summarize} from "./multi-asset-v526.js";
import {requestFx} from "./fx-history-v529r4.js";
import {sharedMetal} from "./metal-cache-v531.js";
import {tagged} from "./diagnostics-v529r2.js";
export function bucketDays(days){if(![30,90,365,1826,3652,7305].includes(days))throw tagged("fx","fx_schema");return Math.max(365,days)}
const dates=(now,days)=>({to:isoDay(now-DAY),from:isoDay(Date.parse(isoDay(now-DAY))-(days-1)*DAY)});
function rowsFrom(m){return [...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,rate])=>({date,base:"USD",quote:"KRW",rate}))}
export function sufficient(d,now,days){
 if(!Array.isArray(d?.rows)||!Number.isFinite(Date.parse(d.fetchedAt))||Date.parse(d.fetchedAt)>now+600000||now-Date.parse(d.fetchedAt)>7*DAY)return false;
 const {from,to}=dates(now,days),points=rowsFrom(fxMap(d.rows)).filter(r=>r.date>=from&&r.date<=to).map(r=>({date:r.date,price:r.rate}));
 return summarize(points,from,to).period.complete;
}
export function fxWindows(from,to){
 const result=[];for(let t=Date.parse(from);t<=Date.parse(to);t+=1900*DAY)result.push([isoDay(t),isoDay(Math.min(Date.parse(to),t+1899*DAY))]);return result;
}
export async function requestBoundedFx(from,to,request=requestFx){
 const parts=await Promise.all(fxWindows(from,to).map(([a,b])=>request(a,b)));
 const m=new Map();for(const part of parts)for(const [d,v] of part){if(m.has(d)&&m.get(d)!==v)throw tagged("fx","fx_schema");m.set(d,v)}return m;
}
export async function refreshRange(now,days,saved,request=requestFx){
 const {from,to}=dates(now,days),padding=isoDay(Date.parse(from)-35*DAY);
 const old=fxMap(saved?.rows),last=[...old.keys()].filter(d=>d<=to).sort().at(-1);
 const incremental=sufficient(saved,now,days)&&!!last;
 const start=incremental?isoDay(Math.max(Date.parse(padding),Date.parse(last)-34*DAY)):padding;
 const incoming=await requestBoundedFx(start,to,request);
 if(incremental)for(const d of old.keys())if(d>=start&&d<=to&&!incoming.has(d))throw tagged("fx","fx_schema");
 const merged=new Map(incremental?[...old].filter(([d])=>d>=padding&&d<=to):[]);
 for(const [d,v] of incoming)merged.set(d,v);
 const result={rows:rowsFrom(merged),fetchedAt:new Date(now).toISOString(),refreshMode:incremental?"incremental":"full",refreshFrom:start,refreshTo:to};
 if(!sufficient(result,now,days))throw tagged("fx","fx_schema");
 // If a full reload was necessary, preserve overlapping observed dates.
 if(!incremental)for(const d of old.keys())if(d>=padding&&d<=to&&!merged.has(d))throw tagged("fx","fx_schema");return result;
}
export async function getChartFx(context,days){
 const bucket=bucketDays(days);
 const d=await sharedMetal(context.env.COPPER_DB,"fx-history-"+bucket,DAY,(value,now)=>sufficient(value,now,bucket),saved=>refreshRange(Date.now(),bucket,saved));
 return {...d,state:d.state==="saved"?"stale":d.state==="fresh"?"refreshed":"fresh"};
}
