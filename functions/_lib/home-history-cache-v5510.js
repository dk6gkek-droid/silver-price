// Homepage XAG only. D1 is shared across edge locations; HTML never refreshes.
import {DAY,dayKey,isoDay,num} from "./multi-asset-v526.js";
import {homeHistory} from "../../home-history-v5507.js";
const TABLE="silver_home_history_v5510", RESOURCE="XAG";
export const DDL="CREATE TABLE IF NOT EXISTS "+TABLE+" (resource TEXT PRIMARY KEY CHECK(resource='XAG'), payload TEXT, due INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0, token TEXT NOT NULL DEFAULT '')";
const SELECT="SELECT payload,due,lock_until FROM "+TABLE+" WHERE resource=?1";
const CLAIM="UPDATE "+TABLE+" SET token=?1,lock_until=?2 WHERE resource=?3 AND due<=?4 AND lock_until<=?4 RETURNING resource";
const STORE="UPDATE "+TABLE+" SET payload=?1,due=?2,lock_until=0,token='' WHERE resource=?3 AND token=?4 RETURNING resource";
const MAX_AGE=7*DAY, FRESH=DAY, RETRY=5*60*1000, LEASE=45000;
const canonical=c=>new URL(c.request.url).hostname==="silver-today.com";
const primary=db=>typeof db.withSession==="function"?db.withSession("first-primary"):db;
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const parse=s=>{try{return JSON.parse(s)}catch{return null}};
const edgeKey=(c,k)=>new Request(new URL("/__edgecache/"+k,c.request.url));
const KEY="home-history-XAG-v5510";
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function interval(now){
 const midnight=Math.floor(now/DAY)*DAY;
 return {from:isoDay(midnight-390*DAY),to:isoDay(midnight-DAY),start:(midnight-390*DAY)/1000,end:midnight/1000-1};
}
// Only actual UTC daily means. A partial/truncated response never replaces a good snapshot.
export function normalizeHomeSnapshot(raw,now=Date.now(),legacy=false){
 if(!raw||(!legacy&&raw.symbol!==RESOURCE)||(raw.symbol!=null&&raw.symbol!==RESOURCE)||!Array.isArray(raw.rows)||raw.rows.length>(legacy?10000:400))return null;
 const fetched=typeof raw.fetchedAt==="string"?Date.parse(raw.fetchedAt):NaN;
 if(!Number.isFinite(fetched)||now-fetched>MAX_AGE||fetched>now+600000)return null;
 const {from,to}=interval(now),m=new Map();
 for(const r of raw.rows){
  const d=dayKey(r?.day??r?.date??r?.timestamp??r?.time??r?.__date);
  if(!d)return null;
  if(d<from||d>to)continue;
  const p=num(r.avg_price);
  if(!Number.isFinite(p)||p<.000001||p>1000000||(m.has(d)&&m.get(d)!==p))return null;
  if(r.symbol!=null&&r.symbol!==RESOURCE)return null;
  m.set(d,p);
 }
 const rows=[...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,avg_price])=>({day,avg_price}));
 const model=homeHistory(rows,{xagUsd:1,updatedAt:new Date(now).toISOString()},now);
 if(!model||!model.ranges[365]||!model.ranges[90]||!model.ranges[30]||Object.values(model.metrics).some(v=>!v))return null;
 return {symbol:RESOURCE,fetchedAt:new Date(fetched).toISOString(),rows};
}
const fresh=(d,now)=>!!d&&now-Date.parse(d.fetchedAt)<FRESH;
const rank=(a,b)=>b.rows.at(-1).day.localeCompare(a.rows.at(-1).day)||Date.parse(b.fetchedAt)-Date.parse(a.fetchedAt);
const best=(...a)=>a.filter(Boolean).sort(rank)[0]||null;
async function edgeRead(c,k,now,legacy=false){try{return normalizeHomeSnapshot(await (await caches.default.match(edgeKey(c,k)))?.json(),now,legacy)}catch{return null}}
async function rowRead(c){if(!canonical(c)||!c.env?.COPPER_DB)return null;try{return await q(primary(c.env.COPPER_DB),SELECT,RESOURCE).first()}catch{return null}}
async function sources(c,now){
 const [row,edge,old,newer]=await Promise.all([rowRead(c),edgeRead(c,KEY,now),edgeRead(c,"raw-XAG-8500-v36",now,true),edgeRead(c,"raw-XAG-v547",now,true)]);
 const db=normalizeHomeSnapshot(parse(row?.payload),now);
 return {row,db,winner:best(db,edge,old,newer)};
}
export async function readHomeHistorySnapshot(c,now=Date.now()){
 const [row,edge]=await Promise.all([rowRead(c),edgeRead(c,KEY,now)]);
 return best(normalizeHomeSnapshot(parse(row?.payload),now),edge);
}
async function edgeSave(c,d,now){
 try{const old=await edgeRead(c,KEY,now);if(best(d,old)===d)await caches.default.put(edgeKey(c,KEY),new Response(JSON.stringify(d),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=604800"}}))}catch{}
}
async function load(c,now,fetcher,clock){
 if(!c.env?.GOLD_API_KEY)throw Error("unconfigured");
 const {start,end}=interval(now),u=new URL("https://api.gold-api.com/history");
 for(const [k,v] of Object.entries({symbol:RESOURCE,startTimestamp:start,endTimestamp:end,groupBy:"day",aggregation:"avg",orderBy:"asc"}))u.searchParams.set(k,String(v));
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const r=await fetcher(u.toString(),{headers:{"x-api-key":c.env.GOLD_API_KEY,Accept:"application/json"},signal:controller.signal});
  if(!r.ok)throw Error("upstream");
  const body=await r.text();
  if(body.length>500000)throw Error("size");
  const d=normalizeHomeSnapshot({symbol:RESOURCE,fetchedAt:new Date(clock()).toISOString(),rows:JSON.parse(body)},clock());
  if(!d)throw Error("coverage");
  return d;
 }finally{clearTimeout(timer)}
}
async function refresh(c,s,clock,fetcher,pause,wait){
 if(!canonical(c)||!c.env?.COPPER_DB)return s.winner;
 const db=primary(c.env.COPPER_DB);
 let row=s.row;
 try{
  if(!row){await db.prepare(DDL).run();await q(db,"INSERT OR IGNORE INTO "+TABLE+"(resource) VALUES (?1)",RESOURCE).run();row=await q(db,SELECT,RESOURCE).first()}
  let now=clock();
  const saved=normalizeHomeSnapshot(parse(row?.payload),now),fallback=best(saved,s.winner);
  if(row.due>now)return fallback;
  const token=crypto.randomUUID();
  const claim=await q(db,CLAIM,token,now+LEASE,RESOURCE,now).first();
  if(!claim){
   if(fallback||!wait)return fallback;
   for(const ms of [500,1000,2000,3500,6000,3000]){
    await pause(ms);
    const r=await rowRead(c);const d=normalizeHomeSnapshot(parse(r?.payload),clock());
    if(d||!r||r.due>clock()||r.lock_until<=clock())return d;
   }
   return null;
  }
  // A fresh valid legacy/edge seed avoids a redundant upstream call on migration.
  let d=fallback,due=now+RETRY;
  try{
   if(fresh(fallback,now))due=Date.parse(fallback.fetchedAt)+FRESH;
   else{
    const incoming=await load(c,now,fetcher,clock);
    d=best(incoming,fallback);
    if(d!==incoming||fallback&&fallback.rows.some(r=>r.day>=interval(clock()).from&&!incoming.rows.some(x=>x.day===r.day)))throw Error("regression");
    due=Date.parse(d.fetchedAt)+FRESH;
   }
  }catch{d=fallback;due=clock()+RETRY}
  const stored=await q(db,STORE,d?JSON.stringify(d):null,due,RESOURCE,token).first();
  if(!stored)return best(normalizeHomeSnapshot(parse((await rowRead(c))?.payload),clock()),fallback);
  if(d)await edgeSave(c,d,clock());
  return normalizeHomeSnapshot(d,clock());
 }catch{return s.winner}
}
export async function homeHistoryData(c,{clock=Date.now,fetcher=fetch,pause=delay}={}){
 const now=clock(),s=await sources(c,now);
 if(!canonical(c))return {snapshot:s.winner,stale:true};
 // Serve good saved data immediately while refreshing or migrating a seed.
 if(s.winner){
  if((!s.db||!fresh(s.db,now)||rank(s.db,s.winner)>0)&&!(s.row?.due>now)){
   const p=refresh(c,s,clock,fetcher,pause,false);
   if(c.waitUntil)c.waitUntil(p);else await p;
  }
  return {snapshot:s.winner,stale:!fresh(s.winner,now)};
 }
 const snapshot=await refresh(c,s,clock,fetcher,pause,true);
 return {snapshot,stale:!fresh(snapshot,clock())};
}
