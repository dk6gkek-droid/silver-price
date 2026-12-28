// V52.6: independent multi-asset reference-price analysis, never modifies legacy APIs.
export const DAY=86400000, OZ=31.1034768;
export const SYMBOLS=Object.freeze(["XAU","XAG","HG","XPT","XPD","BTC","ETH"]);
export const PERIODS=Object.freeze([30,90,365,1826,3652,7305]);
export const ASSETS=Object.freeze(Object.fromEntries(SYMBOLS.map(symbol=>[symbol,Object.freeze({
 symbol, kind:symbol==="HG"?"unverified":(["BTC","ETH"].includes(symbol)?"coin":"precious"),
 nativeUnit:symbol==="HG"?null:(["BTC","ETH"].includes(symbol)?"coin":"troy oz")
})])));
export const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
export const num=v=>typeof v==="number"||(typeof v==="string"&&v.trim()!==""&&/^[+\-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+\-]?\d+)?$/.test(v.trim()))?Number(v):NaN;
export const isoDay=t=>new Date(t).toISOString().slice(0,10);
const monthLengths=[0,31,28,31,30,31,30,31,31,30,31,30,31];
function validCalendarDay(d){
 const m=Number(d.slice(5,7)),day=Number(d.slice(8,10));
 if(day<1||m<1||m>12)return false;
 if(m!==2||day!==29)return day<=monthLengths[m];
 const y=Number(d.slice(0,4));
 return y%4===0&&(y%100!==0||y%400===0);
}
export function dayKey(v){
 if(v==null||v==="")return null;
 if(typeof v==="string"){
  v=v.trim();
  if(/^\d{4}-\d{2}-\d{2}/.test(v)){
   const d=v.slice(0,10);
   if(!validCalendarDay(d))return null;
   if(v===d)return d;
   // Only UTC midnight is accepted without an explicit timezone.
   if(/^\d{4}-\d{2}-\d{2}[ T]00:00:00(?:\.0+)?$/.test(v))return d;
   const m=v.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+\-]\d{2}(?::?\d{2})?)$/);
   if(!m||+m[2]>23||+m[3]>59||+m[4]>59)return null;
   let zone=m[6];if(zone!=="Z"){if(zone.length===3)zone+=":00";else if(zone.length===5)zone=zone.slice(0,3)+":"+zone.slice(3)}
   const x=Date.parse(m[1]+"T"+m[2]+":"+m[3]+":"+m[4]+(m[5]||"")+zone);return Number.isFinite(x)?isoDay(x):null;
  }
 }
 if(typeof v!=="number"&&!(typeof v==="string"&&/^\d{9,13}$/.test(v)))return null;
 const n=Number(v);if(!Number.isInteger(n)||n<0)return null;
 // Historical Unix seconds (9/10 digits) or millisecond timestamps (12/13 digits).
 const digits=String(n).length;if(![9,10,12,13].includes(digits))return null;
 const t=digits<=10?n*1000:n;
 return Number.isFinite(t)&&t<253402300800000?isoDay(t):null;
}
export function quoteTime(v,now){
 if(v==null||v==="")return null;
 if(typeof v==="string"&&!/^\d{10,13}$/.test(v)){
  if(!dayKey(v)||!v.includes("T")||!/(?:Z|[+\-]\d{2}:\d{2})$/.test(v))return null;
  const t=Date.parse(v);return Number.isFinite(t)&&t<=now+600000?new Date(t).toISOString():null;
 }
 if(typeof v!=="number"&&typeof v!=="string")return null;
 const n=Number(v),t=n<1e12?n*1000:n;
 return Number.isFinite(t)&&t>0&&t<=now+600000?new Date(t).toISOString():null;
}
export function parseQuote(symbol,raw,now=Date.now()){
 if(!SYMBOLS.includes(symbol)||!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("invalid_quote");
 if(raw.symbol!=null&&raw.symbol!==symbol)throw Error("unexpected_symbol");
 if(raw.currency!=null&&raw.currency!=="USD")throw Error("unexpected_currency");
 const priceUsd=num(raw.price),updatedAt=quoteTime(raw.updatedAt??raw.timestamp,now);
 if(!positive(priceUsd)||!updatedAt||now-Date.parse(updatedAt)>4*DAY)throw Error("invalid_or_old_quote");
 return {symbol,priceUsd,updatedAt};
}
export function parseFx(raw,now=Date.now()){
 const r=Array.isArray(raw)?raw.find(x=>x?.base==="USD"&&x?.quote==="KRW"):raw;
 const rate=num(r?.rate),date=dayKey(r?.date);
 if(r?.base!=="USD"||r?.quote!=="KRW"||!positive(rate)||!date||now-Date.parse(date)>7*DAY||Date.parse(date)>now)throw Error("invalid_fx");
 return {rate,date};
}
export function quoteView(q,fx){
 const a=ASSETS[q.symbol];
 const result={...q,nativeCurrency:"USD",nativeUnit:a.nativeUnit,unitStatus:a.nativeUnit?"documented":"unverified",krw:null,fx:null};
 if(!a.nativeUnit||!fx)return result;
 const native=q.priceUsd*fx.rate;
 if(!positive(native))return result;
 result.fx={usdKrw:fx.rate,date:fx.date};
 if(a.kind==="coin")result.krw={perCoin:native};
 else {const g=native/OZ;result.krw={perGram:g,perDon:g*3.75,per100g:g*100,per500g:g*500,perKg:g*1000,perTroyOz:native}}
 if(Object.values(result.krw).some(v=>!positive(v))){result.krw=null;result.fx=null}
 return result;
}
// Validation of a shared history payload needs only the count of unambiguous dates.
export function hasHistory(raw){
 const seen=new Map();
 for(const r of raw){
  if(!r||typeof r!=="object")continue;
  const date=dayKey(r.day??r.date??r.timestamp??r.time??r.__date),p=num(r.avg_price);
  if(!date||date<"1900-01-01"||date>"2100-12-31"||!positive(p))continue;
  if(!seen.has(date))seen.set(date,p);
  else if(seen.get(date)!==p)seen.set(date,null);
 }
 let count=0;
 for(const value of seen.values())if(value!==null&&++count>=20)return true;
 return false;
}
export function normalizeDaily(raw,from,to){
 let ordered=true,previous="";
 const map=new Map(),bad=new Set();let invalid=0,duplicates=0,conflicts=0,outOfRange=0;
 for(const r of Array.isArray(raw)?raw:[]){
  if(!r||typeof r!=="object"){invalid++;continue}
  const date=dayKey(r.day??r.date??r.timestamp??r.time??r.__date),p=num(r.avg_price);
  if(!date||!positive(p)){invalid++;continue}
  if(date<from||date>to){outOfRange++;continue}
  if(map.has(date)){duplicates++;if(map.get(date)!==p&&!bad.has(date)){conflicts++;bad.add(date)}}
  else {if(date<previous)ordered=false;previous=date;map.set(date,p)}
 }
 for(const d of bad)map.delete(d);
 const rows=[];
 for(const [date,priceUsd] of map)rows.push({date,priceUsd});
 if(!ordered)rows.sort((a,b)=>a.date.localeCompare(b.date));
 return {rows,quality:{rawRows:Array.isArray(raw)?raw.length:0,invalid,duplicates,conflictingDays:conflicts,outOfRange}};
}
export function fxMap(raw){
 const map=new Map(),bad=new Set();
 for(const r of Array.isArray(raw)?raw:[]){
  const date=dayKey(r?.date),rate=num(r?.rate);
  if(r?.base!=="USD"||r?.quote!=="KRW"||!date||!positive(rate))continue;
  if(map.has(date)&&map.get(date)!==rate)bad.add(date);else map.set(date,rate);
 }
 for(const d of bad)map.delete(d);return map;
}
export function localSeries(symbol,raw,fxRows,currency,from,to){
 if(!SYMBOLS.includes(symbol)||!["USD","KRW"].includes(currency))throw Error("invalid_asset_or_currency");
 if(!ASSETS[symbol].nativeUnit)throw Error("unit_unverified");
 const n=normalizeDaily(raw,from,to),rates=currency==="KRW"?fxMap(fxRows):null,rows=[];let missingFx=0,invalidConverted=0;
 for(const r of n.rows){
  const fxRate=rates?rates.get(r.date):1;
  if(!positive(fxRate)){missingFx++;continue}
  const price=r.priceUsd*fxRate;
  if(!positive(price)){invalidConverted++;continue}
  rows.push({date:r.date,price,priceUsd:r.priceUsd,fxRate});
 }
 return {symbol,currency,unit:ASSETS[symbol].nativeUnit,rows,quality:{...n.quality,assetDays:n.rows.length,missingFx,invalidConverted}};
}
export function windowDates(days,now=Date.now()){
 if(!PERIODS.includes(days))throw Error("invalid_period");
 const to=isoDay(now-DAY),from=isoDay(Date.parse(to)-(days-1)*DAY);return {from,to,days};
}
const diff=(a,b)=>(Date.parse(a)-Date.parse(b))/DAY;
const pct=(a,b)=>(a/b-1)*100;
export function summarize(rows,from,to){
 const days=diff(to,from)+1,first=rows[0],last=rows.at(-1);
 let maxGap=0,peak=first,worst={pct:0,peakDate:first?.date??null,troughDate:first?.date??null,peakPrice:first?.price??null};
 for(let i=0;i<rows.length;i++){
  const r=rows[i];if(i)maxGap=Math.max(maxGap,diff(r.date,rows[i-1].date));
  if(r.price>peak.price)peak=r;
  const dd=pct(r.price,peak.price);
  if(dd<worst.pct)worst={pct:dd,peakDate:peak.date,troughDate:r.date,peakPrice:peak.price};
 }
 const startGap=first?diff(first.date,from):null,endGap=last?diff(to,last.date):null;
 const complete=rows.length>=Math.max(2,Math.ceil(days*.55))&&startGap>=0&&endGap>=0&&startGap<=7&&endGap<=7&&maxGap<=14&&diff(last.date,first.date)>=days-15;
 const recovery=worst.pct<0?rows.find(r=>r.date>worst.troughDate&&r.price>=worst.peakPrice):null;
 const change=rows.length>=2?pct(last.price,first.price):null;
 const observed=rows.length>=2?{returnPct:change,mddPct:worst.pct,peakDate:worst.peakDate,troughDate:worst.troughDate,recoveryDate:recovery?.date??null,recoveryDays:recovery?diff(recovery.date,worst.troughDate):null}:null;
 return {period:{requestedFrom:from,requestedTo:to,actualFrom:first?.date??null,actualTo:last?.date??null,observations:rows.length,calendarCoveragePct:rows.length/days*100,startGapDays:startGap,endGapDays:endGap,maxGapDays:rows.length>=2?maxGap:null,complete},observed,periodStats:complete?observed:null};
}
export function sampleRows(rows,days){
 if(days<=370)return rows.map(({date,price})=>({date,price}));
 const m=new Map();for(const r of rows)m.set(r.date.slice(0,7),r);
 const a=[...m.values()];if(rows[0]&&a[0]?.date!==rows[0].date)a.unshift(rows[0]);
 return a.map(({date,price})=>({date,price}));
}
// Common observation dates only; no rank if one requested asset has insufficient coverage.
export function compareAligned(series,from,to){
 if(!Array.isArray(series)||series.length<2||new Set(series.map(s=>s.symbol)).size!==series.length||new Set(series.map(s=>s.currency)).size!==1)throw Error("invalid_comparison");
 const maps=series.map(s=>new Map(s.rows.map(r=>[r.date,r.price]))),dates=[...maps[0].keys()].filter(d=>d>=from&&d<=to&&maps.every(m=>m.has(d))).sort();
 const rows=series.map((s,i)=>({symbol:s.symbol,...summarize(dates.map(date=>({date,price:maps[i].get(date)})),from,to)}));
 const complete=rows.every(s=>s.period.complete);
 return {currency:series[0].currency,matchedDays:dates.length,actualFrom:dates[0]??null,actualTo:dates.at(-1)??null,complete,assets:rows,ranking:complete?rows.map(s=>({symbol:s.symbol,returnPct:s.periodStats.returnPct})).sort((a,b)=>b.returnPct-a.returnPct):null};
}
