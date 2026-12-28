// V55.0-01: pure, bounded, provider-independent reference-price analysis.
// No fetch, database writes, forward-fill, trading signal, or production route.
import {DAY,dayKey,num,positive} from "./multi-asset-v526.js";
export const VERSION="v550-01";
export const CATALOG=Object.freeze(Object.fromEntries([
 ["XAG","precious","troy oz","existing"],["XAU","precious","troy oz","existing"],
 ["XPT","precious","troy oz","existing"],["XPD","precious","troy oz","existing"],
 ["HG","industrial","lb","rights_hold"],["AL","industrial","metric ton","candidate"],
 ["NI","industrial","metric ton","candidate"],["ZN","industrial","metric ton","candidate"],
 ["OIL_AVG","energy","barrel","candidate"],["WTI","energy","barrel","candidate"],["BRENT","energy","barrel","candidate"],
 ["HENRY_HUB","energy","MMBtu","candidate"]
].map(([id,category,unit,stage])=>[id,Object.freeze({id,category,unit,stage})])));
export const RULES=Object.freeze({minCalendarCoverage:.60,maxBoundaryDays:7,maxGapDays:14,maxRows:10000,maxAssets:12,maxDailyDays:8500,maxMonths:300,maxCacheAgeDays:7});
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const date=d=>typeof d==="string"&&dayKey(d)===d&&/^\d{4}-\d{2}-\d{2}$/.test(d);
const month=d=>typeof d==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(d)&&date(d+"-01");
const monthNum=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1;
const epoch=d=>Date.parse(d+"T00:00:00Z");
const step=(a,b,f)=>f==="daily"?(epoch(b)-epoch(a))/DAY:monthNum(b)-monthNum(a);
const pct=(a,b)=>(a/b-1)*100;
const last=a=>a.at(-1);
const own=(o,k)=>Object.hasOwn(o,k);
const str=s=>typeof s==="string"&&s.trim().length>0&&s.length<=150;
const iso=t=>new Date(t).toISOString();
const MAX=RULES.maxRows;
const validTime=(t,now,maxAge)=>typeof t==="string"&&Number.isFinite(Date.parse(t))&&Date.parse(t)<=now+600000&&now-Date.parse(t)<=maxAge;
const aggregationFor={daily:new Set(["daily_average","daily_close"]),monthly:new Set(["monthly_average","month_end"])};
function validateRequest({ids,from,to,frequency,aggregation,currency,now}){
 if(!Array.isArray(ids)||ids.length<1||ids.length>RULES.maxAssets||new Set(ids).size!==ids.length||ids.some(id=>!own(CATALOG,id)))throw Error("invalid_assets");
 if(!["daily","monthly"].includes(frequency)||!aggregationFor[frequency].has(aggregation))throw Error("invalid_frequency_or_aggregation");
 if(!["USD","KRW"].includes(currency)||frequency==="monthly"&&currency==="KRW")throw Error("unsupported_currency_frequency");
 const check=frequency==="daily"?date:month;
 if(!check(from)||!check(to)||!finite(now)||!Number.isFinite(new Date(now).getTime()))throw Error("invalid_or_incomplete_period");
 const span=step(from,to,frequency);
 if(!finite(span)||span<1||span>=(frequency==="daily"?RULES.maxDailyDays:RULES.maxMonths)||to>=(frequency==="daily"?iso(now).slice(0,10):iso(now).slice(0,7)))throw Error("invalid_or_incomplete_period");
}
function coverage(rows,from,to,frequency){
 const periods=step(from,to,frequency)+1,first=rows[0]?.period??null,end=last(rows)?.period??null;
 let maxGap=0;for(let i=1;i<rows.length;i++)maxGap=Math.max(maxGap,step(rows[i-1].period,rows[i].period,frequency));
 const startGap=first===null?null:step(from,first,frequency),endGap=end===null?null:step(end,to,frequency);
 const complete=rows.length>=2&&(frequency==="monthly"?rows.length===periods&&startGap===0&&endGap===0&&maxGap===1:
 rows.length>=Math.ceil(periods*RULES.minCalendarCoverage)&&startGap<=RULES.maxBoundaryDays&&endGap<=RULES.maxBoundaryDays&&maxGap<=RULES.maxGapDays);
 return {requestedFrom:from,requestedTo:to,actualFrom:first,actualTo:end,observations:rows.length,expectedCalendarPeriods:periods,coveragePct:100*rows.length/periods,startGap,endGap,maxGap:rows.length>=2?maxGap:null,complete};
}
function normalize(rows,parsePeriod,from,to){
 if(!Array.isArray(rows)||rows.length>MAX)throw Error("invalid_row_count");
 const values=new Map();let rejected=0,duplicates=0,conflicts=0,nonPositive=0,outside=0;
 for(const row of rows){
  const p=row?.period,v=num(row?.price);
  if(!parsePeriod(p)){rejected++;continue}
  if(p<from||p>to){outside++;continue}
  if(!finite(v)){rejected++;continue}
  // E.g. a negative oil benchmark cannot be silently dropped to produce return ratios.
  if(v<=0){nonPositive++;continue}
  if(values.has(p)){duplicates++;if(values.get(p)!==v)conflicts++;continue}
  values.set(p,v);
 }
 const sorted=[...values].sort(([a],[b])=>a.localeCompare(b)).map(([period,price])=>({period,price}));
 let weekends=0,repeatedAdjacent=0;for(let i=0;i<sorted.length;i++){
  if(date(sorted[i].period)&&[0,6].includes(new Date(epoch(sorted[i].period)).getUTCDay()))weekends++;
  if(i&&sorted[i].price===sorted[i-1].price)repeatedAdjacent++;
 }
 return {rows:sorted,quality:{inputRows:rows.length,rejected,duplicates,conflicts,nonPositive,outside,weekendObservations:weekends,repeatedAdjacent,valid:!(rejected||conflicts||nonPositive)}};
}
function normalizeFx(fx,from,to,now){
 if(!fx||fx.base!=="USD"||fx.quote!=="KRW"||!str(fx.source)||!validTime(fx.fetchedAt,now,RULES.maxCacheAgeDays*DAY))return null;
 try{const x=normalize(fx.rows,date,from,to);return x.quality.valid&&(!x.rows.length||last(x.rows).period<=iso(Date.parse(fx.fetchedAt)).slice(0,10))?x:null}catch{return null}
}
function prepare(id,input,fxMap,request){
 const {from,to,frequency,aggregation,currency,now}=request,asset=CATALOG[id];
 const unavailable=(reason,quality=null)=>({id,state:"unavailable",reason,quality,rows:[],coverage:null,metadata:null});
 if(!input)return unavailable("missing_snapshot");
 if(input.id!==id||input.currency!=="USD"||input.unit!==asset.unit||input.frequency!==frequency||input.aggregation!==aggregation||!str(input.source)||!str(input.benchmark))return unavailable("incompatible_metadata");
 // Monthly archives may publish with a lag. Freshness policy describes ingestion age, not a real-time quote.
 if(!validTime(input.fetchedAt,now,(frequency==="daily"?RULES.maxCacheAgeDays:45)*DAY))return unavailable("stale_or_invalid_snapshot");
 let parsed;try{parsed=normalize(input.rows,frequency==="daily"?date:month,from,to)}catch{return unavailable("invalid_row_count")}
 const q=parsed.quality;
 if(parsed.rows.length&&last(parsed.rows).period>iso(Date.parse(input.fetchedAt)).slice(0,frequency==="daily"?10:7))return unavailable("observation_after_fetch",q);
 if(!q.valid)return unavailable(q.nonPositive?"non_positive_price_unsupported":"invalid_observations",q);
 const rows=[];let unmatchedFx=0;
 for(const r of parsed.rows){
  const fx=currency==="KRW"?fxMap?.get(r.period):1;
  if(!positive(fx)){unmatchedFx++;continue}
  if(!positive(r.price*fx))return unavailable("conversion_overflow",q);
  rows.push({period:r.period,price:r.price*fx,priceUsd:r.price,fx});
 }
 const meta={source:input.source,benchmark:input.benchmark,unit:input.unit,nativeCurrency:input.currency,fetchedAt:input.fetchedAt,frequency,aggregation};
 return {id,state:rows.length>=2?"observed":"unavailable",reason:rows.length>=2?null:"insufficient_observations",metadata:meta,quality:{...q,unmatchedFx},coverage:coverage(rows,from,to,frequency),rows};
}
// Reuse the same validation and daily coverage rules without constructing a
// ranking or chart for each single-metal FX attribution candidate.
export function impactWindow(from,to,now){
 const cache=new Map();
 return (id,input,fx)=>{
  const request={ids:[id],from,to,frequency:"daily",aggregation:"daily_average",currency:"KRW",now};
  validateRequest(request);
  if(!cache.has(fx)){
   const parsed=normalizeFx(fx,from,to,now);
   cache.set(fx,parsed?new Map(parsed.rows.map(r=>[r.period,r.price])):null);
  }
  const rates=cache.get(fx);
  if(!rates)return null;
  const item=prepare(id,input,rates,request);
  if(!item.coverage?.complete)return null;
  const v=metrics(item.rows,"KRW","daily")?.fxDecomposition;
  if(!v||sampleCommon(item.rows,"daily").some(r=>!positive(r.price/item.rows[0].price*100)))return null;
  return {period:item.coverage,unmatchedFx:item.quality.unmatchedFx,...v};
 };
}
function metrics(rows,currency,frequency){
 const first=rows[0],end=last(rows);if(rows.length<2)return null;
 let peak=first,worst={pct:0,peakPeriod:first.period,troughPeriod:first.period,peakPrice:first.price};
 for(const r of rows){if(r.price>peak.price)peak=r;const drawdown=pct(r.price,peak.price);if(drawdown<worst.pct)worst={pct:drawdown,peakPeriod:peak.period,troughPeriod:r.period,peakPrice:peak.price}}
 const recovered=worst.pct<0?rows.find(r=>r.period>worst.troughPeriod&&r.price>=worst.peakPrice):null;
 const priceReturn=pct(end.price,first.price),usdReturn=pct(end.priceUsd,first.priceUsd),fxReturn=pct(end.fx,first.fx);
 const n={returnPct:priceReturn,mddPct:worst.pct,peakPeriod:worst.peakPeriod,troughPeriod:worst.troughPeriod,recoveryPeriod:recovered?.period??null,recoveryState:worst.pct===0?"no_drawdown":recovered?"recovered":"not_recovered",
  recoveryPeriodsFromTrough:recovered?step(worst.troughPeriod,recovered.period,frequency):null,recoveryPeriodsFromPeak:recovered?step(worst.peakPeriod,recovered.period,frequency):null,
  fxDecomposition:currency==="KRW"?{usdReturnPct:usdReturn,fxReturnPct:fxReturn,interactionPct:usdReturn*fxReturn/100,totalPct:priceReturn}:null};
 if(![priceReturn,usdReturn,fxReturn,usdReturn*fxReturn/100,worst.pct].every(finite))return null;return n;
}
function sampleCommon(rows,frequency){
 if(frequency==="monthly"||rows.length<=370)return rows;
 const sampled=new Map();for(const r of rows)sampled.set(r.period.slice(0,7),r);
 const out=[...sampled.values()];if(out[0].period!==rows[0].period)out.unshift(rows[0]);return out;
}
export function analyzeBasket({ids,series,fx=null,from,to,frequency="daily",aggregation="daily_average",currency="USD",now=Date.now()}){
 const request={ids,from,to,frequency,aggregation,currency,now};validateRequest(request);
 const fxResult=currency==="KRW"?normalizeFx(fx,from,to,now):null,fxMap=fxResult?new Map(fxResult.rows.map(r=>[r.period,r.price])):null;
 const prepared=ids.map(id=>prepare(id,series&&own(series,id)?series[id]:null,fxMap,request));
 const statuses=prepared.map(({rows,...meta})=>meta);
 const base={version:VERSION,generatedAt:iso(now),requested:{ids:[...ids],from,to,frequency,aggregation,currency},fx:currency==="KRW"?{source:fxResult?fx.source:null,fetchedAt:fxResult?fx.fetchedAt:null,quality:fxResult?.quality??null}:null,
  statuses,period:null,assets:[],ranking:null,points:[],state:"unavailable",reason:null,
  methodology:{basis:"reference_price_change_only",costsIncluded:false,missingValues:"no_imputation",observations:"provider records, not verified trading sessions",sampling:"daily statistics use all matched observations; longer charts use last observed point each month plus first",monthlyKrwSupported:false}};
 if(prepared.some(p=>p.state==="unavailable"))return {...base,reason:currency==="KRW"&&!fxResult?"fx_unavailable":"asset_unavailable"};
 const maps=prepared.map(p=>new Map(p.rows.map(r=>[r.period,r])));
 const periods=prepared[0].rows.map(r=>r.period).filter(p=>maps.every(m=>m.has(p)));
 const common=periods.map(period=>({period})),period=coverage(common,from,to,frequency);
 if(periods.length<2)return {...base,period,reason:"insufficient_common_observations"};
 const aligned=maps.map(m=>periods.map(p=>m.get(p)));
 const assets=ids.map((id,i)=>({id,metrics:period.complete?metrics(aligned[i],currency,frequency):null}));
 const points=sampleCommon(common,frequency).map(({period:p})=>({period:p,values:Object.fromEntries(ids.map((id,i)=>[id,maps[i].get(p).price/aligned[i][0].price*100]))}));
 if(points.some(p=>Object.values(p.values).some(n=>!positive(n)))||period.complete&&assets.some(a=>!a.metrics))return {...base,period,reason:"numeric_overflow"};
 const ranking=period.complete?assets.map(a=>({id:a.id,returnPct:a.metrics.returnPct})).sort((a,b)=>b.returnPct-a.returnPct||a.id.localeCompare(b.id)):null;
 return {...base,state:period.complete?"complete":"partial",reason:period.complete?null:"coverage_below_threshold",period,assets,ranking,points};
}
// Existing Gold API records must explicitly contain avg_price. Never use close/max/legacy fallback.
export function adaptGoldSnapshot(id,payload){
 if(!["XAG","XAU","XPT","XPD"].includes(id)||payload?.symbol!==id||!Array.isArray(payload.rows)||payload.rows.length>MAX)return null;
 return {id,source:"Gold API",benchmark:"International USD daily reference average",unit:"troy oz",currency:"USD",frequency:"daily",aggregation:"daily_average",fetchedAt:payload.fetchedAt,
 rows:payload.rows.map(r=>({period:dayKey(r?.day??r?.date??r?.timestamp??r?.time??r?.__date),price:r?.avg_price}))};
}
export function adaptKrwSnapshot(payload){
 if(!Array.isArray(payload?.rows)||payload.rows.length>MAX)return null;
 return {base:"USD",quote:"KRW",source:"Frankfurter",fetchedAt:payload.fetchedAt,rows:payload.rows.map(r=>({period:r?.base==="USD"&&r?.quote==="KRW"&&date(r?.date)?r.date:null,price:r?.rate}))};
}
