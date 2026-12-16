// D1 single-flight cache, independent of legacy silver and copper tables.
import {tagged,fromError,safeDiagnostic} from "./diagnostics-v529r2.js";
const names=new Set(["history-XAU","history-XPT","history-XPD","spot-XAU","spot-XPT","spot-XPD","fx-usd-krw"]);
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
export async function sharedMetal(db,name,ttl,check,load,clock=Date.now,tokenFactory=()=>crypto.randomUUID()){
 const source=name.startsWith("history-")?"history":name.startsWith("spot-")?"spot":"fx";
 const fxHistory=FX_NAMES.has(name),ptShort=name==="history-XPT-365";
 if(!db||(!names.has(name)&&!fxHistory&&!ptShort))throw tagged(source,"invalid_cache");
 const conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;
 // Separate table; existing precious/copper rows never changed.
 const sql=s=>fxHistory?s.replace("metal_cache_v531","metal_fx_cache_v5313"):ptShort?s.replace("metal_cache_v531","metal_pt_cache_v5321"):s;
 const view=(r,now)=>{
  const data=parse(r?.payload),diag=parse(r?.diagnostic);
  if(safe(check,data,now))return {...data,state:diag?"saved":"cached",diagnostic:diag?safeDiagnostic(diag):null};
  const d=diag?safeDiagnostic(diag):{source,code:"cooldown",upstreamStatus:null};throw tagged(d.source,d.code,d.upstreamStatus)
 };
 const readRow=async()=>{try{return await q(conn,sql(SELECT),name).first()}catch{throw tagged(source,"invalid_cache")}};
 let r=null;
 try{r=await readRow()}catch(e){if(!fxHistory&&!ptShort)throw e}
 if(!r&&(fxHistory||ptShort)){try{await conn.prepare(ptShort?PT_DDL:FX_DDL).run();await q(conn,ptShort?PT_INSERT:FX_INSERT,name).run();r=await readRow()}catch{throw tagged(source,"invalid_cache")}}
 if(!r)throw tagged(source,"invalid_cache");
 let now=clock();
 if(r.due>now||r.lock_until>now)return view(r,now);
 const token=tokenFactory();let claim;try{claim=await q(conn,sql(CLAIM),token,now+120000,name,now).first()}catch{throw tagged(source,"invalid_cache")}
 if(!claim)return view(await readRow(),clock());
 let data=null,diagnostic=null,due;
 try{
  data=await load(parse(r.payload));if(!safe(check,data,clock()))throw tagged(source,source==="history"?"history_schema":source==="spot"?"quote_schema":"fx_schema");
  if(JSON.stringify(data).length>900000)throw tagged(source,"body_too_large");
  due=clock()+ttl;
 }catch(e){
  diagnostic=fromError(e);const saved=parse(r.payload);data=safe(check,saved,clock())?saved:null;due=clock()+3600000;
 }
 let done;try{done=await q(conn,sql(STORE),data?JSON.stringify(data):diagnostic?r.payload:null,due,diagnostic?JSON.stringify(diagnostic):null,name,token).first()}catch{throw tagged(source,"invalid_cache")}
 if(!done)throw tagged(source,"cooldown");
 if(!data)throw tagged(diagnostic?.source,diagnostic?.code,diagnostic?.upstreamStatus);
 return {...data,state:diagnostic?"saved":"fresh",diagnostic}
}
