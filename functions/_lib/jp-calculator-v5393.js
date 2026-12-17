// Cache-only initial calculator data. No upstream calls or writes.
import {DAY,positive,parseQuote,OZ} from "./multi-asset-v526.js";
import {recent,jpyQuote,parseJpy} from "./jp-metals-v539.js";
const unpack=r=>{try{return JSON.parse(r?.payload||"null")}catch{return null}};
export function silverJpySnapshot(d,now=Date.now()){
 if(d?.currency!=="JPY"||!recent(d,now,2*DAY))return null;
 try{const q=parseQuote("XAG",{symbol:"XAG",price:d.xagUsd,updatedAt:d.updatedAt},now);let fx=null;
  try{fx=parseJpy({base:"USD",quote:"JPY",rate:d.usdJpy,date:d.fxDate},now)}catch{}
  return {version:"jp539",...q,quoteFetchedAt:d.fetchedAt,quoteState:"saved",fx:fx?{usdJpy:fx.rate,date:fx.date}:null};
 }catch{return null}
}
export async function readJpCalculator(c,now=Date.now()){
 const db=c.env?.COPPER_DB;
 const [rows,fx,silver]=await Promise.all([
  (async()=>{try{return (await db.prepare("SELECT resource,payload FROM metal_cache_v531 WHERE resource IN (?1,?2,?3)").bind("spot-XAU","spot-XPT","spot-XPD").all()).results||[]}catch{return []}})(),
  (async()=>{try{return unpack(await db.prepare("SELECT payload FROM metal_jpy_cache_v539 WHERE resource=?1").bind("fx-usd-jpy").first())}catch{return null}})(),
  (async()=>{try{const r=await caches.default.match(new Request("https://silver-today.com/__edgecache/current-jpy-v497"));return r?await r.json():null}catch{return null}})()
 ]);
 const result={XAG:silverJpySnapshot(silver,now)};
 for(const s of ["XAU","XPT","XPD"]){try{result[s]=jpyQuote(s,unpack(rows.find(r=>r.resource==="spot-"+s)),fx,now)}catch{result[s]=null}}
 return result;
}
export async function applyJpCalculator(rw,c){let d={};try{d=await readJpCalculator(c)}catch{}rw.on("#mcalc-form",{element(e){e.setAttribute("data-initial-quotes",JSON.stringify(d))}});return rw}
