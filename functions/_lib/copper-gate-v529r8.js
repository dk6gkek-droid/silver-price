// R8 D1 primary is the sole authority to reserve an upstream attempt.
// Never fall back to regional cache for provider calls.
export const LIMIT=3500;
const SELECT="SELECT * FROM copper_gate_v1 WHERE id=1";
const CLAIM="UPDATE copper_gate_v1 SET month=?1, used=CASE WHEN month=?1 THEN used+1 ELSE 1 END, lock_token=?2, lock_until=?3 WHERE id=1 AND lock_until<=?4 AND cooldown_until<=?4 AND (month<>?1 OR used<?5) AND ";
const good=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const parse=s=>{try{return JSON.parse(s)}catch{return null}};
const query=(db,sql,...args)=>db.prepare(sql).bind(...args);
const monthOf=now=>new Date(now).toISOString().slice(0,7);
export function nextMonth(now){const d=new Date(now);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)}
export function retryDelay(status,headers,now){
 if(status===429){
  const raw=headers?.get("Retry-After"),secs=raw!==null&&raw!==undefined&&/^\d+$/.test(raw)?Number(raw):0;
  const requested=Number.isSafeInteger(secs)&&secs>0?Math.min(secs*1000,32*86400000):0;
  const scope=headers?.get("X-RateLimit-Scope")||"";
  return Math.max(3600000,requested,/month|quota/i.test(scope)?nextMonth(now)-now:0);
 }
 return 600000;
}
function view(row,name,valid,now){
 const d=parse(row[name+"_json"]),data=valid(d)?d:null;
 let state=row[name+"_state"];if(!data&&state==="ok")state="pending";
 if(row.cooldown_until>now&&!data)state="rate_limited";
 if(!data&&row.month===monthOf(now)&&row.used>=LIMIT)state="budget_exhausted";
 if(!data&&row.lock_until>now&&state!=="budget_exhausted")state="pending";
 return {data,state,http:row[name+"_http"]??null};
}
export async function globalResource(db,name,ttl,load,valid,clock=Date.now,tokenFactory=()=>crypto.randomUUID()){
 if(!["spot","history"].includes(name))throw Error("invalid_resource");
 if(!db)return {data:null,state:"db_required",http:null};
 // D1 sessions first-primary prevents replica reads from extending stale decisions.
 const conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;
 try{
  let row=await conn.prepare(SELECT).first();
  if(!row)return {data:null,state:"db_required",http:null};
  let now=clock();
  if(row[name+"_due"]>now||row.lock_until>now||row.cooldown_until>now||(row.month===monthOf(now)&&row.used>=LIMIT))return view(row,name,valid,now);
  const token=tokenFactory(),month=monthOf(now);
  // A reservation is charged even on failure. No retry after an ambiguous write.
  const claim=await query(conn,CLAIM+name+"_due<=?4 RETURNING used",month,token,now+120000,now,LIMIT).first();
  if(!claim){row=await conn.prepare(SELECT).first();return row?view(row,name,valid,clock()):{data:null,state:"db_required",http:null}}
  let data=null,state="ok",http=200,delay=ttl*1000,cooldown=0;
  try{data=await load();if(!valid(data))throw Error("schema")}
  catch(e){
   data=null;http=Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:null;
   state=http===429?"rate_limited":[401,403].includes(http)?"access_required":"unavailable";
   delay=retryDelay(http,e.headers,clock());
   if(http===429||http===401||http===403)cooldown=clock()+delay;
  }
  now=clock();
  const sql="UPDATE copper_gate_v1 SET "+name+"_due=?1, "+name+"_json=?2, "+name+"_state=?3, "+name+"_http=?4, cooldown_until=MAX(cooldown_until,?5), lock_until=0, lock_token='' WHERE id=1 AND lock_token=?6 RETURNING id";
  // Preserve last valid snapshot on provider error; validation enforces its age/window.
  const previous=parse(row[name+"_json"]),saved=data??(valid(previous)?previous:null);
  const done=await query(conn,sql,now+delay,saved===null?null:JSON.stringify(saved),state,http,cooldown,token).first();
  if(!done)return {data:null,state:"pending",http:null};
  return {data:saved,state:data?"ok":state,http};
 }catch{return {data:null,state:"db_unavailable",http:null}}
}
export async function quotaStatus(db,now=Date.now()){
 if(!db)return {configured:false,available:false,used:null,limit:LIMIT,month:monthOf(now)};
 try{const conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;const r=await conn.prepare("SELECT month,used,cooldown_until,spot_due,history_due,lock_until FROM copper_gate_v1 WHERE id=1").first();
 return {configured:true,available:!!r,used:r?r.month===monthOf(now)?r.used:0:null,limit:LIMIT,month:monthOf(now),cooldownUntil:r&&r.cooldown_until>now?new Date(r.cooldown_until).toISOString():null,refreshDue:{spot:r?.spot_due??null,history:r?.history_due??null},lockActive:!!r&&r.lock_until>now}
 }catch{return {configured:true,available:false,used:null,limit:LIMIT,month:monthOf(now)}}
}
