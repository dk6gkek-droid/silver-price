// V52.9R4: bounded USD/KRW history refresh; exact observation dates, no imputation.
import {DAY,dayKey,num,isoDay,fxMap,summarize} from "./multi-asset-v526.js";
import {tagged} from "./diagnostics-v529r2.js";
const MAX_BYTES=2*1024*1024, MAX_ROWS=10000, OVERLAP=35;
function canonical(map){return [...map].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,rate])=>({date,base:"USD",quote:"KRW",rate}))}
export function fxCoverage(rows,now=Date.now()){
 const to=isoDay(now-DAY),from=isoDay(Date.parse(to)-7304*DAY);
 const observations=canonical(fxMap(rows)).filter(r=>r.date>=from&&r.date<=to).map(r=>({date:r.date,price:r.rate}));
 return summarize(observations,from,to).period;
}
export function validateFxRows(rows,from,to,quote="KRW"){
 if(!["KRW","JPY"].includes(quote))throw tagged("fx","fx_schema");
 if(!Array.isArray(rows)||!rows.length||rows.length>MAX_ROWS)throw tagged("fx","fx_schema");
 const m=new Map();
 for(const r of rows){
  const d=dayKey(r?.date),v=num(r?.rate);
  if(!d||r.date!==d||r.base!=="USD"||r.quote!==quote||!Number.isFinite(v)||v<=0||d>to||Date.parse(from)-Date.parse(d)>7*DAY||(m.has(d)&&m.get(d)!==v))throw tagged("fx","fx_schema");
  if(d<from)continue; // documented leading prior observation; never synthesize a rate for from
  m.set(d,v);
 }
 return m;
}
export async function readFxBody(response,signal){
 // Bound both JSON and NDJSON. A read/parse error discards the entire response.
 let reader=null,text="",bytes=0;
 try{
  if(!response.body?.getReader)throw tagged("fx","body_read_error");
  reader=response.body.getReader();const decoder=new TextDecoder("utf-8",{fatal:true});
  for(;;){const {done,value}=await reader.read();if(done)break;
   bytes+=value.byteLength;if(bytes>MAX_BYTES)throw tagged("fx","body_too_large");
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();if(signal.aborted)throw tagged("fx","timeout");
 }catch(e){if(reader)try{await reader.cancel()}catch{};if(e?.diagnostic)throw e;throw tagged("fx",signal.aborted?"timeout":"body_read_error")}
 finally{if(reader)try{reader.releaseLock()}catch{}}
 try{
  text=text.trim();if(!text)throw Error("empty");
  const data=text.startsWith("[")?JSON.parse(text):text.split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s));
  if(!Array.isArray(data)||data.length>MAX_ROWS)throw Error("rows");
  return data;
 }catch{throw tagged("fx","invalid_json")}
}
export async function requestFx(from,to,quote="KRW"){
 if(!["KRW","JPY"].includes(quote))throw tagged("fx","fx_schema");
 const url=new URL("https://api.frankfurter.dev/v2/rates");
 for(const [k,v] of Object.entries({base:"USD",quotes:quote,from,to}))url.searchParams.set(k,v);
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),35000);
 try{
  let r;try{r=await fetch(url.toString(),{headers:{Accept:"application/x-ndjson"},redirect:"manual",signal:c.signal})}catch{throw tagged("fx",c.signal.aborted?"timeout":"network_error")}
  if(r.status>=300&&r.status<400)throw tagged("fx","redirect_blocked",r.status);
  if(!r.ok)throw tagged("fx","upstream_http",r.status);
  return validateFxRows(await readFxBody(r,c.signal),from,to,quote);
 }finally{clearTimeout(timer)}
}
export async function refreshFxHistory(now,saved){
 const to=isoDay(now-DAY),fullFrom=isoDay(now-8507*DAY),target=isoDay(Date.parse(to)-7304*DAY);
 const old=fxMap(saved?.rows),oldDates=[...old.keys()].filter(d=>d<=to).sort(),last=oldDates.at(-1);
 // A complete baseline may be refreshed with a 35-day overlap; partial caches require a full fetch.
 const incremental=!!last&&oldDates[0]<=isoDay(Date.parse(target)+7*DAY)&&Date.parse(to)-Date.parse(last)<=7*DAY&&fxCoverage(saved.rows,now).complete;
 const from=incremental?isoDay(Date.parse(last)-(OVERLAP-1)*DAY):fullFrom;
 const incoming=await requestFx(from,to);
 if(incremental){
  // A truncated overlap must never replace good observations or masquerade as refreshed.
  for(const d of oldDates)if(d>=from&&!incoming.has(d))throw tagged("fx","fx_schema");
 }
 const merged=new Map(incremental?[...old].filter(([d])=>d>=fullFrom&&d<=to):[]);
 for(const [d,v] of incoming)merged.set(d,v);
 const rows=canonical(merged),coverage=fxCoverage(rows,now);
 if(!coverage.complete)throw tagged("fx","fx_schema");
 return {rows,fetchedAt:new Date().toISOString(),refreshMode:incremental?"incremental":"full",baselineFetchedAt:incremental?(saved.baselineFetchedAt??saved.fetchedAt):new Date().toISOString(),refreshFrom:from,refreshTo:to,refreshedObservations:incoming.size};
}
