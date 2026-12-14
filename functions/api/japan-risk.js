// JP-013: isolated daily risk and fixed effective-date cycles. Existing raw cache and FX helper reused.
import {getRaw} from "./history.js";
import {fxData} from "./market-history.js";
import {combine,normalizeMetal,normalizeFx,DAY} from "../_lib/market-series.js";
const cycles=[{"id":"2004","from":"2004-06-30","to":"2006-06-29","rate":"1.25% → 5.25%"},{"id":"2015","from":"2015-12-17","to":"2018-12-20","rate":"0.25–0.50% → 2.25–2.50%"},{"id":"2022","from":"2022-03-17","to":"2023-07-27","rate":"0.25–0.50% → 5.25–5.50%"}];
function summarize(rows,from,to){
 const DAY=86400000,days=(Date.parse(to)-Date.parse(from))/DAY+1;
 const period={requestedFrom:from,requestedTo:to,actualFrom:rows[0]?.date??null,actualTo:rows.at(-1)?.date??null,observations:rows.length,maxGapDays:null,complete:false};
 if(rows.length<2)return {period,returnPct:null,mddPct:null,peakDate:null,troughDate:null,recoveryDate:null,recoveryDays:null,requiredRisePct:null};
 const first=rows[0],last=rows.at(-1);let peak=first,worst=0,p=first,t=first,maxGap=0;
 for(let i=0;i<rows.length;i++){const r=rows[i];if(i)maxGap=Math.max(maxGap,(Date.parse(r.date)-Date.parse(rows[i-1].date))/DAY);if(r.value>peak.value)peak=r;const dd=r.value/peak.value-1;if(dd<worst){worst=dd;p=peak;t=r}}
 period.maxGapDays=maxGap;period.complete=(Date.parse(first.date)-Date.parse(from))/DAY<=7&&(Date.parse(to)-Date.parse(last.date))/DAY<=7&&(Date.parse(last.date)-Date.parse(first.date))/DAY>=days-15&&rows.length>=Math.max(2,Math.floor(days*.55))&&maxGap<=14;
 if(!period.complete)return {period,returnPct:null,mddPct:null,peakDate:null,troughDate:null,recoveryDate:null,recoveryDays:null,requiredRisePct:null};
 const recovered=worst<0?rows.find(r=>r.date>t.date&&r.value>=p.value):null;
 return {period,returnPct:(last.value/first.value-1)*100,mddPct:worst*100,peakDate:p.date,troughDate:t.date,recoveryDate:recovered?.date??null,recoveryDays:recovered?(Date.parse(recovered.date)-Date.parse(t.date))/DAY:null,requiredRisePct:(p.value/t.value-1)*100};
}
function align(g,s,f,from,to){
 const gm=new Map(g.map(x=>[x.date,x.xagUsd])),fm=new Map(f.filter(x=>x.quote==="JPY").map(x=>[x.date,x.rate]));const rows=[];let missingGold=0,missingFx=0,metalDays=0;
 for(const x of s){if(x.date<from||x.date>to)continue;metalDays++;const gold=gm.get(x.date),fx=fm.get(x.date);if(!(gold>0))missingGold++;if(!(fx>0))missingFx++;if(gold>0&&fx>0)rows.push({date:x.date,goldUsd:gold,silverUsd:x.xagUsd,goldJpy:gold*fx/31.1034768,silverJpy:x.xagUsd*fx/31.1034768})}
 return {rows,metalDays,missingGold,missingFx};
}
const fail=(error,status)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});const date=t=>new Date(t).toISOString().slice(0,10);
export async function onRequestGet(context){const u=new URL(context.request.url),mode=u.searchParams.get("mode")||"risk",days=Number(u.searchParams.get("days")||365);if(!["risk","cycles"].includes(mode)||(mode==="risk"&&![365,1826,3652,7305].includes(days)))return fail("invalid_request",400);if(!context.env.GOLD_API_KEY)return fail("history_unconfigured",503);try{const [s,f,g]=await Promise.all([getRaw("XAG",context.env,context,86400),fxData(),mode==="cycles"?getRaw("XAU",context.env,context,172800):Promise.resolve(null)]);if(!s?.rows?.length||!f?.rows?.length||(mode==="cycles"&&!g?.rows?.length))throw Error("unavailable");let result;if(mode==="risk"){const to=date(Date.now()-DAY),from=date(Date.parse(to)-(days-1)*DAY),d=combine(s.rows,f.rows,"JPY",from,to);result={risk:summarize(d.rows.map(r=>({date:r.date,value:r.perGram})),from,to),metalDays:d.metalDays,missingFx:d.missingFx};}else{const gold=normalizeMetal(g.rows),silver=normalizeMetal(s.rows),fx=normalizeFx(f.rows);result={cycles:cycles.map(c=>{const a=align(gold,silver,fx,c.from,c.to);const stats=Object.fromEntries(["goldUsd","silverUsd","goldJpy","silverJpy"].map(k=>[k,summarize(a.rows.map(r=>({date:r.date,value:r[k]})),c.from,c.to)]));return {...c,coverage:{metalDays:a.metalDays,missingGold:a.missingGold,missingFx:a.missingFx},stats}})}}return Response.json({version:"v508",mode,generatedAt:new Date().toISOString(),source:{metal:"Gold API",fx:"Frankfurter"},dataStatus:{silver:s.cacheState||"miss",fx:f.state,...(g?{gold:g.cacheState||"miss"}:{})},...result},{headers:{"Cache-Control":"public,max-age=3600,s-maxage=3600"}})}catch{return fail("japan_analysis_unavailable",502)}}
