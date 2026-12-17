// Cache-only initial calculator data. No upstream calls or writes.
import {DAY,positive,parseQuote,OZ} from "./multi-asset-v526.js";
import {recent,jpyQuote,parseJpy,readLegacyJpy,readD1Jpy,chooseJpyFx,legacyJpyFx} from "./jp-metals-v539.js";
const unpack=r=>{try{return JSON.parse(r?.payload||"null")}catch{return null}};
export function silverJpySnapshot(d,now=Date.now(),sharedFx=legacyJpyFx(d,now)){
 if(d?.currency!=="JPY"||!recent(d,now,2*DAY))return null;
 try{const q=parseQuote("XAG",{symbol:"XAG",price:d.xagUsd,updatedAt:d.updatedAt},now);let fx=null;
  try{if(recent(sharedFx,now,2*DAY))fx=parseJpy(sharedFx.raw,now)}catch{}
  return {version:"jp539",...q,quoteFetchedAt:d.fetchedAt,quoteState:"saved",fx:fx?{usdJpy:fx.rate,date:fx.date}:null,fxFetchedAt:fx?sharedFx.fetchedAt:null,fxState:fx?(sharedFx.state||"saved"):"unavailable"};
 }catch{return null}
}
export async function readJpCalculator(c,now=Date.now()){
 const db=c.env?.COPPER_DB;
 const [rows,d1,silver]=await Promise.all([
  (async()=>{try{return (await db.prepare("SELECT resource,payload FROM metal_cache_v531 WHERE resource IN (?1,?2,?3)").bind("spot-XAU","spot-XPT","spot-XPD").all()).results||[]}catch{return []}})(),
  readD1Jpy(c),readLegacyJpy()
 ]);
 const fx=chooseJpyFx(d1,silver,now),result={XAG:silverJpySnapshot(silver,now,fx)};
 for(const s of ["XAU","XPT","XPD"]){try{result[s]=jpyQuote(s,unpack(rows.find(r=>r.resource==="spot-"+s)),fx,now)}catch{result[s]=null}}
 return result;
}
export async function applyJpCalculator(rw,c){let d={};try{d=await readJpCalculator(c)}catch{}rw.on("#mcalc-form",{element(e){e.setAttribute("data-initial-quotes",JSON.stringify(d))}});return rw}
