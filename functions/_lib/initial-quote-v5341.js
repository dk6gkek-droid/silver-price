// V53.4.1: read-only initial quote HTML. No upstream requests or cache writes.
import {DAY,parseQuote,parseFx,quoteView} from "./multi-asset-v526.js";
const assets=Object.freeze({"/gold-price":["XAU","gold","금"],"/platinum-price":["XPT","pt","백금"],"/palladium-price":["XPD","pd","팔라듐"]});
const recent=(t,now)=>typeof t==="string"&&Number.isFinite(Date.parse(t))&&Date.parse(t)<=now+600000&&now-Date.parse(t)<=2*DAY;
function unpack(row,now){try{const d=JSON.parse(row?.payload);return recent(d?.fetchedAt,now)?d:null}catch{return null}}
export function snapshotFromRows(symbol,rows,now=Date.now()){
 if(!Object.values(assets).some(a=>a[0]===symbol)||!Array.isArray(rows))return null;
 const q=unpack(rows.find(r=>r.resource==="spot-"+symbol),now),f=unpack(rows.find(r=>r.resource==="fx-usd-krw"),now);
 if(!q)return null;
 let spot,fx=null;try{spot=parseQuote(symbol,q.raw,now)}catch{return null}
 if(f)try{fx=parseFx(f.raw,now)}catch{}
 const view=quoteView(spot,fx);
 return {version:"v526",...view,dataStatus:{quote:"saved",quoteFetchedAt:q.fetchedAt,fx:view.fx?"saved":"unavailable",fxFetchedAt:view.fx?f.fetchedAt:null}};
}
export async function readInitialQuote(db,symbol,now=Date.now()){
 if(!db||!Object.values(assets).some(a=>a[0]===symbol))return null;
 try{
  const result=await db.prepare("SELECT resource,payload FROM metal_cache_v531 WHERE resource IN (?1,?2)").bind("spot-"+symbol,"fx-usd-krw").all();
  return snapshotFromRows(symbol,result?.results,now);
 }catch{return null}
}
export function quoteFields(path,d){
 const asset=assets[path];if(!asset||!d||d.symbol!==asset[0])return null;
 const [,prefix,name]=asset,fmt=n=>Math.round(n).toLocaleString("ko-KR"),usd=n=>n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
 const values={ [prefix+"-usd"]:"$"+usd(d.priceUsd), "quote-state":d.krw?"최근 저장 시세":"최근 저장 시세 · 환율 확인 필요",
 "quote-date":name+" 가격 기준 "+new Date(d.updatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" (한국시간)"+(d.fx?" · 환율 기준일 "+d.fx.date:" · 원화 환산 불가")+" · 최근 저장값 · 실시간 체결가 아님."};
 if(d.krw){values[prefix+"-don"]=fmt(d.krw.perDon);values[prefix+"-gram"]=fmt(d.krw.perGram)+"원";values[prefix+"-oz"]=fmt(d.krw.perTroyOz)+"원";values[prefix+"-fx"]=usd(d.fx.usdKrw)+"원"}
 return values;
}
export async function applyInitialQuote(rw,context,path){
 const asset=assets[path];if(!asset)return false;
 const d=await readInitialQuote(context.env?.COPPER_DB,asset[0]);
 const values=quoteFields(path,d);if(!values)return false;
 for(const [id,value] of Object.entries(values))rw.on("#"+id,{element(e){e.setInnerContent(value);if(id==="quote-date")e.setAttribute("data-initial-quote",JSON.stringify(d))}});
 return true;
}
