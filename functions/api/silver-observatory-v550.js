// V55.0-02 preview-only. No collection, no write, no fallback estimate, no retail claims.
import {isPreview} from "../_lib/release-config-v531.js";
import {validPremium} from "../_lib/silver-snapshot-v547.js";
import {VERSION,SOURCES,bankSnapshot,compareRetail} from "../_lib/silver-observatory-v550.js";
const reply=(body,status=200)=>Response.json({version:VERSION,...body},{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
async function cachedBank(db){
 if(!db)return null;
 try{const c=typeof db.withSession==="function"?db.withSession("first-primary"):db;
  const row=await c.prepare("SELECT payload FROM silver_snapshot_v547 WHERE resource=?1").bind("premium-actual").first();
  return typeof row?.payload==="string"&&row.payload.length<100000?JSON.parse(row.payload):null;
 }catch{return null}
}
export async function onRequest(context){
 if(!isPreview(context)||context.env?.SILVER_OBSERVATORY_PREVIEW_ENABLED!=="1")return reply({error:"preview_disabled"},404);
 if(context.request.method!=="GET")return reply({error:"method_not_allowed"},405);
 if(new URL(context.request.url).search)return reply({error:"invalid_request"},400);
 const now=Date.now(),snapshot=await cachedBank(context.env?.COPPER_DB);
 const bank=validPremium(snapshot,now)?bankSnapshot(snapshot,now):null;
 return reply({mode:"preview_cache_only",bank,bankStatus:bank?(bank.stale?"stale":"observed"):"unavailable",retail:compareRetail([],{now}),sources:SOURCES,notice:"판매처 가격 수집·재배포 권한 및 동일 상품 조건 미확정. 현재 최저가 없음."});
}
