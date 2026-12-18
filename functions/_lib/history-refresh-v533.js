// V53.3: refresh a complete history baseline without discarding older valid observations.
import {DAY,isoDay,normalizeDaily,summarize} from "./multi-asset-v526.js";
import {tagged} from "./diagnostics-v529r2.js";
export function planHistory(symbol,short,saved,now){
 const to=isoDay(now-DAY),span=short?400:8500,from=isoDay(Date.parse(to)-(span-1)*DAY),target=isoDay(Date.parse(to)-((short?365:7305)-1)*DAY);
 const old=saved?.symbol===symbol?normalizeDaily(saved.rows,from,to).rows:[];
 const last=old.at(-1)?.date,first=old[0]?.date;
 // A previously complete baseline is eligible even if the last refresh was delayed.
 // Limit overlap recovery to 60 days; require good historic coverage up to the actual last date.
 const baseline=last&&first&&Date.parse(to)-Date.parse(last)<=60*DAY&&summarize(old.filter(r=>r.date>=target).map(r=>({date:r.date,price:r.priceUsd})),target,last).period.complete;
 // Palladium can have a shorter observed history. Probe the full range weekly
 // while maintaining the recent tail. Never infer coverage from refresh mode.
 const fullAt=saved?.lastFullAt??(saved?.refreshMode==="full"?saved.fetchedAt:null);
 const age=now-Date.parse(fullAt);
 const tail=isoDay(Date.parse(to)-364*DAY);
 const partial=symbol==="XPD"&&!short&&!baseline&&age>=0&&age<7*DAY&&first<tail&&
  summarize(old.filter(r=>r.date>=tail).map(r=>({date:r.date,price:r.priceUsd})),tail,to).period.complete;
 const incremental=!!(baseline||partial);
 const start=incremental?isoDay(Math.max(Date.parse(from),Date.parse(last)-34*DAY)):from;
 return {from,to,start,old,incremental,lastFullAt:fullAt};
}
export function mergeHistory(symbol,plan,raw,now){
 const incoming=normalizeDaily(raw,plan.start,plan.to);
 if(incoming.rows.length<1||incoming.quality.conflictingDays)throw tagged("history","history_schema");
 const m=new Map(plan.incremental?plan.old.map(r=>[r.date,r.priceUsd]):[]);
 if(plan.incremental){
  const dates=new Set(incoming.rows.map(r=>r.date));
  for(const r of plan.old)if(r.date>=plan.start&&!dates.has(r.date))throw tagged("history","history_schema");
 }else if(plan.old.length>=20){
  // Never replace a good old snapshot with a truncated full response.
  const dates=new Set(incoming.rows.map(r=>r.date));
  if(plan.old.some(r=>!dates.has(r.date)))throw tagged("history","history_schema");
 }
 for(const r of incoming.rows)m.set(r.date,r.priceUsd);
 const rows=[...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,avg_price])=>({day,avg_price}));
 if(rows.length<20)throw tagged("history","history_schema");
 const last=rows.at(-1).day;
 if(Date.parse(plan.to)-Date.parse(last)>7*DAY)throw tagged("history","history_schema");
 return {symbol,rows,fetchedAt:new Date(now).toISOString(),lastFullAt:plan.incremental?plan.lastFullAt:new Date(now).toISOString(),refreshMode:plan.incremental?"incremental":"full"};
}
