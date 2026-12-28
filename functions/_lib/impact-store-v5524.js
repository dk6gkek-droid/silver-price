// One shared derived result. Never store raw prices, provider responses or HTML.
import {DAY,windowDates,dayKey,isoDay} from "./multi-asset-v526.js";
import {RULES} from "./commodity-engine-v550.js";
export const PERIODS24=Object.freeze([30,90,365,1826]);
export const METALS24=Object.freeze(["XAG","XAU","XPT","XPD"]);
export const DDL24="CREATE TABLE IF NOT EXISTS impact_v5524 (id INTEGER PRIMARY KEY CHECK(id=1), calculated INTEGER NOT NULL, through_day TEXT NOT NULL, payload TEXT NOT NULL)";
export const WRITE24=`INSERT INTO impact_v5524(id,calculated,through_day,payload) VALUES(1,?1,?2,?3)
 ON CONFLICT(id) DO UPDATE SET calculated=excluded.calculated,through_day=excluded.through_day,payload=excluded.payload
 WHERE excluded.calculated>impact_v5524.calculated AND
 (excluded.through_day>=impact_v5524.through_day OR excluded.calculated-impact_v5524.calculated>172800000)`;
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const gap=(a,b)=>(Date.parse(a)-Date.parse(b))/DAY;
function validRow(r,id,g,at,now){
 const p=r?.period;
 if(r?.id!==id||p?.complete!==true||p.requestedFrom!==g.from||p.requestedTo!==g.to)return false;
 const {actualFrom:a,actualTo:b,observations:n,maxGap:m}=p;
 if(![a,b].every(d=>typeof d==="string"&&dayKey(d)===d&&d>=g.from&&d<=g.to)||a>=b)return false;
 if(![r.fxAt,r.metalAt].every(v=>{
  const t=typeof v==="string"?Date.parse(v):NaN;
  return Number.isFinite(t)&&t<=at&&now-t<=RULES.maxCacheAgeDays*DAY&&isoDay(t)>=b;
 }))return false;
 if(p.startGap!==gap(a,g.from)||p.endGap!==gap(g.to,b)||Math.max(p.startGap,p.endGap)>RULES.maxBoundaryDays||
    !Number.isInteger(m)||m<1||m>RULES.maxGapDays||p.expectedCalendarPeriods!==g.days||
    !Number.isInteger(n)||n<Math.ceil(g.days*RULES.minCalendarCoverage)||n>gap(b,a)+1||!close(p.coveragePct,100*n/g.days)||
    !Number.isInteger(r.unmatchedFx)||r.unmatchedFx<0||r.unmatchedFx>g.days-n)return false;
 const {usdReturnPct:u,fxReturnPct:f,interactionPct:i,totalPct:t}=r;
 return [u,f,i,t].every(Number.isFinite)&&Math.min(u,f,t)>=-100&&close(u*f/100,i)&&close(u+f+i,t);
}
export function validImpact(s,now){
 if(!Number.isSafeInteger(s?.at)||s.at>now||s.at<now-2*DAY||!Array.isArray(s.groups)||s.groups.length!==4)return false;
 return PERIODS24.every((days,i)=>{
  const g=s.groups[i],{from,to}=windowDates(days,s.at);
  return g?.days===days&&g.from===from&&g.to===to&&Array.isArray(g.rows)&&g.rows.length===4&&
    METALS24.every((id,j)=>validRow(g.rows[j],id,g,s.at,now));
 });
}
export async function storedImpact(db,now){
 try{
  const row=await db.prepare("SELECT payload FROM impact_v5524 WHERE id=1").first();
  if(typeof row?.payload!=="string"||row.payload.length>50000)return null;
  const s=JSON.parse(row.payload);
  return validImpact(s,now)?s:null;
 }catch{return null}
}
export function persistImpact(c,s){
 if(!c.waitUntil||!validImpact(s,s.at))return;
 const db=c.env.COPPER_DB;
 const through=s.groups.flatMap(g=>g.rows.map(r=>r.period.actualTo)).sort()[0];
 const write=()=>db.prepare(WRITE24).bind(s.at,through,JSON.stringify(s)).run();
 c.waitUntil((async()=>{
  try{await write()}catch(e){
   if(!/no such table/i.test(String(e?.message)))throw e;
   await db.prepare(DDL24).run();await write();
  }
 })().catch(()=>console.warn("impact_snapshot_write_failed")));
}
