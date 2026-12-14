// JP-014: fixed, same-date endpoint-month averages. Existing upstream cache/normalizers reused.
import {getRaw} from "./history.js";
import {fxData} from "./market-history.js";
import {normalizeMetal,normalizeFx} from "../_lib/market-series.js";
function monthBounds(month){const from=month+"-01",start=Date.parse(from),d=new Date(start);d.setUTCMonth(d.getUTCMonth()+1);const end=d.getTime()-86400000;return {from,to:new Date(end).toISOString().slice(0,10),days:(end-start)/86400000+1}}
function monthly(gold,silver,fx,month){
 const {from,to,days}=monthBounds(month),DAY=86400000;
 const gm=new Map(gold.filter(x=>x.date>=from&&x.date<=to).map(x=>[x.date,x.xagUsd])),fm=new Map(fx.filter(x=>x.quote==="JPY"&&x.date>=from&&x.date<=to).map(x=>[x.date,x.rate]));
 let goldSum=0,silverSum=0,missingGold=0,missingFx=0,metalDays=0;const dates=[];
 for(const s of silver){if(s.date<from||s.date>to)continue;metalDays++;const g=gm.get(s.date),f=fm.get(s.date);if(!(g>0))missingGold++;if(!(f>0))missingFx++;if(!(g>0&&f>0&&s.xagUsd>0))continue;dates.push(s.date);goldSum+=g*f/31.1034768;silverSum+=s.xagUsd*f/31.1034768}
 const n=dates.length,actualFrom=dates[0]??null,actualTo=dates.at(-1)??null;let maxGapDays=null;if(n>=2)maxGapDays=Math.max(...dates.slice(1).map((d,i)=>(Date.parse(d)-Date.parse(dates[i]))/DAY));
 const complete=n>=Math.ceil(days*.55)&&maxGapDays!==null&&maxGapDays<=14&&(Date.parse(actualFrom)-Date.parse(from))/DAY<=7&&(Date.parse(to)-Date.parse(actualTo))/DAY<=7;
 return {month,requestedFrom:from,requestedTo:to,actualFrom,actualTo,observations:n,metalDays,missingGold,missingFx,maxGapDays,complete,goldJpyPerGram:complete?goldSum/n:null,silverJpyPerGram:complete?silverSum/n:null};
}
const fail=(error,status)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
export async function onRequestGet(context){if(new URL(context.request.url).search)return fail("invalid_request",400);if(!context.env.GOLD_API_KEY)return fail("history_unconfigured",503);try{const [g,s,f]=await Promise.all([getRaw("XAU",context.env,context,172800),getRaw("XAG",context.env,context,86400),fxData()]);if(!g?.rows?.length||!s?.rows?.length||!f?.rows?.length)throw Error("unavailable");const gold=normalizeMetal(g.rows),silver=normalizeMetal(s.rows),fx=normalizeFx(f.rows);return Response.json({version:"v509",currency:"JPY",unit:"per gram",generatedAt:new Date().toISOString(),source:{metal:"Gold API",fx:"Frankfurter"},dataStatus:{gold:g.cacheState||"miss",silver:s.cacheState||"miss",fx:f.state},months:["2014-01","2026-08"].map(month=>monthly(gold,silver,fx,month))},{headers:{"Cache-Control":"public,max-age=3600,s-maxage=3600"}})}catch{return fail("asset_comparison_unavailable",502)}}
