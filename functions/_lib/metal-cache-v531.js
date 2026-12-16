// D1 single-flight cache, independent of legacy silver and copper tables.
import {tagged,fromError,safeDiagnostic} from "./diagnostics-v529r2.js";
const names=new Set(["history-XAU","history-XPT","history-XPD","spot-XAU","spot-XPT","spot-XPD","fx-usd-krw"]);
const SELECT="SELECT * FROM metal_cache_v531 WHERE resource=?1";
const CLAIM="UPDATE metal_cache_v531 SET token=?1,lock_until=?2 WHERE resource=?3 AND due<=?4 AND lock_until<=?4 RETURNING resource";
const STORE="UPDATE metal_cache_v531 SET payload=?1,due=?2,diagnostic=?3,lock_until=0,token='' WHERE resource=?4 AND token=?5 RETURNING resource";
const parse=s=>{try{return JSON.parse(s)}catch{return null}},q=(db,s,...a)=>db.prepare(s).bind(...a);
function safe(check,d,now){try{return !!d&&check(d,now)}catch{return false}}
export async function sharedMetal(db,name,ttl,check,load,clock=Date.now,tokenFactory=()=>crypto.randomUUID()){
 const source=name.startsWith("history-")?"history":name.startsWith("spot-")?"spot":"fx";
 if(!db||!names.has(name))throw tagged(source,"invalid_cache");
 const conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;
 const view=(r,now)=>{
  const data=parse(r?.payload),diag=parse(r?.diagnostic);
  if(safe(check,data,now))return {...data,state:diag?"saved":"cached",diagnostic:diag?safeDiagnostic(diag):null};
  const d=diag?safeDiagnostic(diag):{source,code:"cooldown",upstreamStatus:null};throw tagged(d.source,d.code,d.upstreamStatus)
 };
 const readRow=async()=>{try{return await q(conn,SELECT,name).first()}catch{throw tagged(source,"invalid_cache")}};
 let r=await readRow();if(!r)throw tagged(source,"invalid_cache");
 let now=clock();
 if(r.due>now||r.lock_until>now)return view(r,now);
 const token=tokenFactory();let claim;try{claim=await q(conn,CLAIM,token,now+120000,name,now).first()}catch{throw tagged(source,"invalid_cache")}
 if(!claim)return view(await readRow(),clock());
 let data=null,diagnostic=null,due;
 try{
  data=await load();if(!safe(check,data,clock()))throw tagged(source,source==="history"?"history_schema":source==="spot"?"quote_schema":"fx_schema");
  if(JSON.stringify(data).length>900000)throw tagged(source,"body_too_large");
  due=clock()+ttl;
 }catch(e){
  diagnostic=fromError(e);const saved=parse(r.payload);data=safe(check,saved,clock())?saved:null;due=clock()+3600000;
 }
 let done;try{done=await q(conn,STORE,data?JSON.stringify(data):null,due,diagnostic?JSON.stringify(diagnostic):null,name,token).first()}catch{throw tagged(source,"invalid_cache")}
 if(!done)throw tagged(source,"cooldown");
 if(!data)throw tagged(diagnostic?.source,diagnostic?.code,diagnostic?.upstreamStatus);
 return {...data,state:diagnostic?"saved":"fresh",diagnostic}
}
