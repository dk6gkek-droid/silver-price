// V55.0-01 preview diagnostic: read existing caches only, no upstream calls or writes.
import {isPreview} from "../_lib/release-config-v531.js";
import {PERIODS,windowDates} from "../_lib/multi-asset-v526.js";
import {VERSION,adaptGoldSnapshot,adaptKrwSnapshot,analyzeBasket} from "../_lib/commodity-engine-v550.js";
const IDS=Object.freeze(["XAG","XAU","XPT","XPD"]);
const reply=(body,status=200)=>Response.json({version:VERSION,...body},{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
const TABLES=new Set(["metal_cache_v531","metal_pt_cache_v5321","metal_fx_cache_v5313"]);
async function readDb(db,table,name){
 if(!db||!TABLES.has(table))return null;
 try{const conn=typeof db.withSession==="function"?db.withSession("first-primary"):db;
  const row=await conn.prepare("SELECT payload FROM "+table+" WHERE resource=?1").bind(name).first();
  if(typeof row?.payload!=="string"||row.payload.length>1_200_000)return null;return JSON.parse(row.payload);
 }catch{return null}
}
async function readSilver(){
 try{const response=await caches.default.match(new Request("https://silver-today.com/__edgecache/raw-XAG-8500-v36"));
  if(!response)return null;const body=await response.text();if(body.length>4_000_000)return null;return JSON.parse(body);
 }catch{return null}
}
const grade={complete:2,partial:1,unavailable:0};
function choose(id,candidates,from,to,now){
 const valid=candidates.map(p=>adaptGoldSnapshot(id,p)).filter(Boolean);
 if(!valid.length)return null;
 return valid.map(s=>{try{const result=analyzeBasket({ids:[id],series:{[id]:s},from,to,now});return {s,g:grade[result.state],n:result.period?.observations??0}}catch{return {s,g:-1,n:0}}})
  .sort((a,b)=>b.g-a.g||b.n-a.n||(Date.parse(b.s.fetchedAt)||0)-(Date.parse(a.s.fetchedAt)||0))[0].s;
}
export async function onRequest(context){
 if(!isPreview(context)||context.env?.COMMODITY_ANALYSIS_PREVIEW_ENABLED!=="1")return reply({error:"preview_disabled"},404);
 if(context.request.method!=="GET")return reply({error:"method_not_allowed"},405);
 const p=new URL(context.request.url).searchParams,keys=[...p.keys()],currency=p.get("currency")??"KRW",dayText=p.get("days")??"365",days=Number(dayText);
 if(keys.some(k=>!["currency","days"].includes(k))||new Set(keys).size!==keys.length||!["USD","KRW"].includes(currency)||!PERIODS.includes(days)||String(days)!==dayText)return reply({error:"invalid_request"},400);
 try{
  const now=Date.now(),{from,to}=windowDates(days,now),db=context.env.COPPER_DB;
  const [silver,gold,platinum,palladium,shortPt,fx]=await Promise.all([
   readSilver(),readDb(db,"metal_cache_v531","history-XAU"),readDb(db,"metal_cache_v531","history-XPT"),readDb(db,"metal_cache_v531","history-XPD"),
   days<=365?readDb(db,"metal_pt_cache_v5321","history-XPT-365"):null,
   currency==="KRW"?readDb(db,"metal_fx_cache_v5313","fx-history-"+Math.max(365,days)):null
  ]);
  const series={XAG:adaptGoldSnapshot("XAG",silver),XAU:adaptGoldSnapshot("XAU",gold),XPT:choose("XPT",[platinum,shortPt],from,to,now),XPD:adaptGoldSnapshot("XPD",palladium)};
  const result=analyzeBasket({ids:IDS,series,fx:adaptKrwSnapshot(fx),from,to,currency,now});
  return reply({...result,mode:"preview_cache_only",held:[{id:"HG",reason:"provider_rights_pending"}]},result.state==="unavailable"?503:200);
 }catch{return reply({error:"analysis_unavailable"},503)}
}
