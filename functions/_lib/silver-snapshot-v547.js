// V54.7 — isolated D1 snapshots, only canonical-host APIs may write.
import {DAY,dayKey,positive} from "./multi-asset-v526.js";
import {validAnalysis,cycleCount} from "./longterm-quality-v547.js";
export const DDL="CREATE TABLE IF NOT EXISTS silver_snapshot_v547 (resource TEXT PRIMARY KEY CHECK(resource IN ('current','premium-actual','premium-estimate','longterm')), payload TEXT NOT NULL, asof INTEGER NOT NULL, fetched INTEGER NOT NULL, quality INTEGER NOT NULL DEFAULT 0)";
const SELECT="SELECT payload FROM silver_snapshot_v547 WHERE resource=?1";
const UPSERT="INSERT INTO silver_snapshot_v547(resource,payload,asof,fetched,quality) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(resource) DO UPDATE SET payload=excluded.payload,asof=excluded.asof,fetched=excluded.fetched,quality=excluded.quality WHERE (excluded.asof>silver_snapshot_v547.asof OR (excluded.asof=silver_snapshot_v547.asof AND excluded.fetched>silver_snapshot_v547.fetched)) AND (excluded.quality>=silver_snapshot_v547.quality OR silver_snapshot_v547.fetched<?6)";
const dates=(v,now,max)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=now+600000&&now-Date.parse(v)<=max;
const dbFor=c=>{try{return new URL(c.request.url).hostname==="silver-today.com"?c.env?.COPPER_DB:null}catch{return null}};
const conn=db=>typeof db.withSession==="function"?db.withSession("first-primary"):db;
const key=(c,k)=>new Request(new URL("/__edgecache/"+k,c.request.url));
const keys={current:"v49-trust-html-current","premium-actual":"v49-trust-html-premium","premium-estimate":"v49-trust-html-premium",longterm:"longterm-final-v547"};
const validFxDate=(v,now)=>typeof v==="string"&&dayKey(v)===v&&Date.parse(v)<=now&&now-Date.parse(v)<=7*DAY;
export function validCurrent(d,now=Date.now()){
 return !!d&&positive(d.xagUsd)&&positive(d.usdKrw)&&positive(d.xagUsd*d.usdKrw)&&dates(d.updatedAt,now,4*DAY)&&dates(d.fetchedAt,now,2*DAY)&&
  validFxDate(d.fxDate,now);
}
export function validPremium(d,now=Date.now()){
 if(!d||!["actual","estimate"].includes(d.mode)||![d.customerBuy,d.customerSell,d.theoretical1kg].every(positive)||d.customerSell>=d.customerBuy||!dates(d.quoteAt,now,4*DAY)||!dates(d.fetchedAt,now,2*DAY))return false;
 if(!Number.isFinite(d.premiumPct)||!Number.isFinite(d.roundTripGapPct)||Math.abs(d.premiumPct-(d.customerBuy/d.theoretical1kg-1)*100)>1e-6||Math.abs(d.roundTripGapPct-(1-d.customerSell/d.customerBuy)*100)>1e-6)return false;
 return d.mode==="actual"||(validFxDate(d.fxDate,now)&&d.termsValidThrough==="2027-06-20"&&new Date(now+9*3600000).toISOString().slice(0,10)<=d.termsValidThrough);
}
const check=(k,d,n)=>k==="current"?validCurrent(d,n):k==="longterm"?validAnalysis(d,n):validPremium(d,n)&&k==="premium-"+d.mode;
const asof=(k,d)=>Date.parse(k==="current"?d.updatedAt:k==="longterm"?d.metrics[20].period.actualTo:d.quoteAt);
const fetched=(k,d)=>Date.parse(k==="longterm"?d.generatedAt:d.fetchedAt);
function choose(k,a,b,n){
 const candidates=[a,b].filter(d=>check(k,d,n));
 if(k==="longterm")candidates.sort((a,b)=>cycleCount(b)-cycleCount(a)||asof(k,b)-asof(k,a)||fetched(k,b)-fetched(k,a));
 else candidates.sort((a,b)=>asof(k,b)-asof(k,a)||fetched(k,b)-fetched(k,a));
 return candidates[0]||null;
}
async function edgeRead(c,k){try{return await (await caches.default.match(key(c,keys[k])))?.json()||null}catch{return null}}
async function dbRead(c,k){const db=dbFor(c);if(!db)return null;try{const r=await conn(db).prepare(SELECT).bind(k).first();return JSON.parse(r?.payload||"null")}catch{return null}}
export async function readSnapshot(c,k,now=Date.now(),seed=false){
 if(!Object.hasOwn(keys,k))return null;
 const [db,edge]=await Promise.all([dbRead(c,k),edgeRead(c,k)]);
 const winner=choose(k,db,edge,now);
 if(seed&&winner&&winner===edge&&dbFor(c))await saveSnapshot(c,k,winner,now);
 return winner;
}
export async function readPremium(c,now=Date.now(),seed=false){
 // Keep a still-valid actual bank quote ahead of a hypothetical estimate.
 return await readSnapshot(c,"premium-actual",now,seed)||await readSnapshot(c,"premium-estimate",now,seed);
}
export async function saveSnapshot(c,k,d,now=Date.now()){
 if(!Object.hasOwn(keys,k)||!check(k,d,now))return false;
 const db=dbFor(c),payload=JSON.stringify(d);
 if(payload.length>850000)return false;
 let saved=false;
 if(db){
  try{
   const s=conn(db),write=()=>s.prepare(UPSERT).bind(k,payload,asof(k,d),fetched(k,d),k==="longterm"?cycleCount(d):0,now-14*DAY).run();
   try{await write()}catch{await s.prepare(DDL).run();await write()}
   saved=true;
  }catch{}
 }
 // Do not overwrite a newer or better edge snapshot; old values remain a useful fallback.
 try{
  const old=await edgeRead(c,k),winner=choose(k,d,old,now);
  if(winner===d&&(k!=="premium-estimate"||!validPremium(old,now)||old.mode!=="actual")){
   await caches.default.put(key(c,keys[k]),new Response(payload,{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age="+(k==="longterm"?1209600:86400)}}));
   saved=true
  }
 }catch{}
 return saved;
}
