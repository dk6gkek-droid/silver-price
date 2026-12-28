// D1 single-flight cache, independent of legacy silver and copper tables.
import {tagged,fromError,safeDiagnostic} from "./diagnostics-v529r2.js";
const names=new Set(["history-XAU","history-XPT","history-XPD","spot-XAU","spot-XPT","spot-XPD","fx-usd-krw"]);
const JPY_NAMES=new Set(["fx-usd-jpy","fx-jpy-history-365","fx-jpy-history-1826","fx-jpy-history-3652","fx-jpy-history-7305"]);
const JPY_DDL="CREATE TABLE IF NOT EXISTS metal_jpy_cache_v539 (resource TEXT PRIMARY KEY CHECK(resource IN ('fx-usd-jpy','fx-jpy-history-365','fx-jpy-history-1826','fx-jpy-history-3652','fx-jpy-history-7305')), payload TEXT, due INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0, token TEXT NOT NULL DEFAULT '', diagnostic TEXT)";
const JPY_INSERT="INSERT OR IGNORE INTO metal_jpy_cache_v539(resource) VALUES (?1)";
const FX_NAMES=new Set(["fx-history-365","fx-history-1826","fx-history-3652","fx-history-7305"]);
const FX_DDL="CREATE TABLE IF NOT EXISTS metal_fx_cache_v5313 (\n resource TEXT PRIMARY KEY CHECK(resource IN ('fx-history-365','fx-history-1826','fx-history-3652','fx-history-7305')),\n payload TEXT,\n due INTEGER NOT NULL DEFAULT 0,\n lock_until INTEGER NOT NULL DEFAULT 0,\n token TEXT NOT NULL DEFAULT '',\n diagnostic TEXT\n)";
const FX_INSERT="INSERT OR IGNORE INTO metal_fx_cache_v5313(resource) VALUES (?1)";
const PT_DDL="CREATE TABLE IF NOT EXISTS metal_pt_cache_v5321 (resource TEXT PRIMARY KEY CHECK(resource='history-XPT-365'), payload TEXT, due INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0, token TEXT NOT NULL DEFAULT '', diagnostic TEXT)";
const PT_INSERT="INSERT OR IGNORE INTO metal_pt_cache_v5321(resource) VALUES (?1)";
const SELECT="SELECT * FROM metal_cache_v531 WHERE resource=?1";
const CLAIM="UPDATE metal_cache_v531 SET token=?1,lock_until=?2 WHERE resource=?3 AND due<=?4 AND lock_until<=?4 RETURNING resource";
const STORE="UPDATE metal_cache_v531 SET payload=?1,due=?2,diagnostic=?3,lock_until=0,token='' WHERE resource=?4 AND token=?5 RETURNING resource";
const parse=s=>{try{return JSON.parse(s)}catch{return null}},q=(db,s,...a)=>db.prepare(s).bind(...a);
function safe(check,d,now){try{return !!d&&check(d,now)}catch{return false}}
export async function sharedMetal(db,name,ttl,check,load,clock=Date.now,tokenFactory=()=>crypto.randomUUID(),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const source=name.startsWith("history-")?"history":name.startsWith("spot-")?"spot":"fx";
 const jpy=JPY_NAMES.has(name),fxHistory=FX_NAMES.has(name),ptShort=name==="history-XPT-365";
 if(!db||(!names.has(name)&&!fxHistory&&!ptShort&&!jpy))throw tagged(source,"invalid_cache");
 const conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;
 // Separate table; existing precious/copper rows never changed.
 const sql=s=>jpy?s.replace("metal_cache_v531","metal_jpy_cache_v539"):fxHistory?s.replace("metal_cache_v531","metal_fx_cache_v5313"):ptShort?s.replace("metal_cache_v531","metal_pt_cache_v5321"):s;
 const view=(r,now)=>{
  if(!r)throw tagged(source,"invalid_cache");
  const data=parse(r?.payload),diag=parse(r?.diagnostic);
  if(safe(check,data,now))return {...data,state:diag||r.due<=now?"saved":"cached",diagnostic:diag?safeDiagnostic(diag):null};
  const d=diag?safeDiagnostic(diag):{source,code:"cooldown",upstreamStatus:null};throw tagged(d.source,d.code,d.upstreamStatus)
 };
 const readRow=async()=>{try{return await q(conn,sql(SELECT),name).first()}catch{throw tagged(source,"invalid_cache")}};
 let r=null;
 try{r=await readRow()}catch(e){if(!fxHistory&&!ptShort&&!jpy)throw e}
 if(!r&&(fxHistory||ptShort||jpy)){try{await conn.prepare(jpy?JPY_DDL:ptShort?PT_DDL:FX_DDL).run();await q(conn,jpy?JPY_INSERT:ptShort?PT_INSERT:FX_INSERT,name).run();r=await readRow()}catch{throw tagged(source,"invalid_cache")}}
 if(!r)throw tagged(source,"invalid_cache");
 let now=clock();
 // Cold followers read the lock owner's result without claiming or calling upstream.
 const waitForOwner=async row=>{
  let t=clock();
  if(row?.due>t||!(row?.lock_until>t))return view(row,t);
  if(safe(check,parse(row?.payload),t)){
   // A concurrent detail/comparison request may already be updating yesterday's data.
   // Give that owner a bounded head start, never claim its lock or start a second fetch.
   if(source==="history"||fxHistory||name.startsWith("fx-jpy-history-")){
    const fallback=row;
    for(const delay of [250,750]){
     try{
      await pause(delay);
      const primary=typeof db.withSession==="function"?db.withSession("first-primary"):db;
      const latest=await q(primary,sql(SELECT),name).first();
      t=clock();
      if(latest?.due>t||!(latest?.lock_until>t)){
       if(safe(check,parse(latest?.payload),t))return view(latest,t);
       break;
      }
     }catch{break}
    }
    return view(fallback,clock());
   }
   return view(row,t);
  }
  const delays=source==="spot"||name==="fx-usd-krw"||name==="fx-usd-jpy"?[250,750,1500,2500,3000,4000]:[500,1500,3000,5000,6000];
  for(const ms of delays){
   await pause(ms);
   const primary=typeof db.withSession==="function"?db.withSession("first-primary"):db;
   try{row=await q(primary,sql(SELECT),name).first()}catch{throw tagged(source,"invalid_cache")}
   t=clock();
   if(row?.due>t||safe(check,parse(row?.payload),t)||!(row?.lock_until>t))return view(row,t);
  }
  return view(row,clock());
 };
 if(r.due>now)return view(r,now);
 if(r.lock_until>now)return waitForOwner(r);
 const token=tokenFactory();let claim;try{claim=await q(conn,sql(CLAIM),token,now+120000,name,now).first()}catch{throw tagged(source,"invalid_cache")}
 if(!claim)return waitForOwner(await readRow());
 let data=null,diagnostic=null,due;
 try{
  data=await load(parse(r.payload));if(!safe(check,data,clock()))throw tagged(source,source==="history"?"history_schema":source==="spot"?"quote_schema":"fx_schema");
  if(JSON.stringify(data).length>900000)throw tagged(source,"body_too_large");
  due=clock()+ttl;
 }catch(e){
  diagnostic=fromError(e);const saved=parse(r.payload);data=safe(check,saved,clock())?saved:null;due=clock()+3600000;
 }
 let done;try{done=await q(conn,sql(STORE),data?JSON.stringify(data):diagnostic?r.payload:null,due,diagnostic?JSON.stringify(diagnostic):null,name,token).first()}catch{
  // A failed write cannot confirm freshness. Preserve a still-valid old value.
  const saved=parse(r.payload);
  if(safe(check,saved,clock()))return {...saved,state:"saved",diagnostic:{source,code:"invalid_cache",upstreamStatus:null}};
  throw tagged(source,"invalid_cache");
 }
 if(!done){
  // Our lock expired. Only the current owner's snapshot is authoritative.
  const current=await readRow();
  if(current?.payload)return view(current,clock());
  throw tagged(source,"cooldown");
 }
 if(!data)throw tagged(diagnostic?.source,diagnostic?.code,diagnostic?.upstreamStatus);
 return {...data,state:diagnostic?"saved":"fresh",diagnostic}
}
