// JP-009: same-date XAU/XAG/JPY comparison. No forward fill.
import {getRaw} from "./history.js";
import {fxData} from "./market-history.js";
import {DAY,OZ,normalizeMetal,normalizeFx,analyze,positive} from "../_lib/market-series.js";
const date=t=>new Date(t).toISOString().slice(0,10);
const round=x=>Math.round(x*1e8)/1e8;
const periods=[1826,3652,7305];
export function compareSeries(gold,silver,fx,from,to,days){
 const g=normalizeMetal(gold).filter(x=>x.date>=from&&x.date<=to);
 const s=normalizeMetal(silver).filter(x=>x.date>=from&&x.date<=to);
 const gm=new Map(g.map(x=>[x.date,x.xagUsd]));
 const fm=new Map(normalizeFx(fx).filter(x=>x.quote==="JPY").map(x=>[x.date,x.rate]));
 const rows=[];let missingGold=0,missingFx=0;
 for(const x of s){
  const goldUsd=gm.get(x.date),rate=fm.get(x.date);
  if(!positive(goldUsd))missingGold++;
  if(!positive(rate))missingFx++;
  if(!positive(goldUsd)||!positive(rate))continue;
  rows.push({date:x.date,goldUsd,silverUsd:x.xagUsd,rate,gold:goldUsd*rate/OZ,silver:x.xagUsd*rate/OZ,ratio:goldUsd/x.xagUsd});
 }
 const stats=key=>analyze({rows:rows.map(r=>({date:r.date,perGram:r[key],usdPerOz:key==="gold"?r.goldUsd:r.silverUsd,fxRate:r.rate})),metalDays:s.length,missingFx},from,to,days);
 const ga=stats("gold"),sa=stats("silver"),first=rows[0],last=rows.at(-1);
 const dates=new Set(sa.points.map(x=>x.date));
 const points=rows.filter(r=>dates.has(r.date)).map(r=>({date:r.date,goldJpy:round(r.gold),silverJpy:round(r.silver),goldIndex:round(r.gold/first.gold*100),silverIndex:round(r.silver/first.silver*100),ratio:round(r.ratio)}));
 const ratios=rows.map(r=>r.ratio);
 return {period:sa.period,coverage:{goldDays:g.length,silverDays:s.length,matchedDays:rows.length,missingGold,missingFx},gold:ga.stats,silver:sa.stats,ratio:{latest:round(last.ratio),date:last.date,min:round(Math.min(...ratios)),max:round(Math.max(...ratios))},sampling:sa.sampling,points};
}
const fail=(error,status)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
export async function onRequestGet(context){
 const days=Number(new URL(context.request.url).searchParams.get("days")||7305);
 if(!periods.includes(days))return fail("invalid_period",400);
 if(!context.env.GOLD_API_KEY)return fail("comparison_unconfigured",503);
 try{
  const to=date(Date.now()-DAY),from=date(Date.parse(to)-(days-1)*DAY);
  const [g,s,f]=await Promise.all([getRaw("XAU",context.env,context,172800),getRaw("XAG",context.env,context,86400),fxData()]);
  if(!g?.rows?.length||!s?.rows?.length||!f?.rows?.length)throw Error("unavailable");
  const result=compareSeries(g.rows,s.rows,f.rows,from,to,days);
  return Response.json({version:"v504",currency:"JPY",unit:"per gram",generatedAt:new Date().toISOString(),source:{metal:"Gold API",fx:"Frankfurter"},dataStatus:{gold:g.cacheState||"miss",goldFetchedAt:g.fetchedAt,silver:s.cacheState||"miss",silverFetchedAt:s.fetchedAt,fx:f.state,fxFetchedAt:f.fetchedAt},...result},{headers:{"Cache-Control":"public,max-age=3600,s-maxage=3600"}});
 }catch{return fail("matched_comparison_unavailable",502)}
}
