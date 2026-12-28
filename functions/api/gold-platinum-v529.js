import {analysisCache} from "../_lib/analysis-cache-v5522.js";
import {fromError} from "../_lib/diagnostics-v529r2.js";
import {previewHost,getPreviewRaw} from "../_lib/preview-data-v529r.js";
import {DAY,windowDates} from "../_lib/multi-asset-v526.js";
import {compareGoldPlatinum} from "../_lib/platinum-pair-v529.js";
const fail=(error,status,diagnostic=null)=>Response.json({version:"v529",error,...(diagnostic?{diagnostic}:{})},{status,headers:{"Cache-Control":"no-store"}});
export async function onRequestGet(context){
 const env=context.env||{};
 if(!previewHost(context))return fail("preview_disabled",404);
 const q=new URL(context.request.url).searchParams,keys=[...q.keys()],rawDays=q.get("days")||"7305",days=Number(rawDays);
 if(keys.length>1||keys.some(k=>k!=="days")||![1826,3652,7305].includes(days)||String(days)!==rawDays)return fail("invalid_period",400);
 const allowed=new Set(String(env.MULTI_ASSET_HISTORY_SYMBOLS||"").split(",").map(s=>s.trim()));
 if(!allowed.has("XAU")||!allowed.has("XPT"))return fail("history_not_enabled_for_pair",403);
 if(!env.GOLD_API_KEY)return fail("history_unconfigured",503);
 try{
  const cache=analysisCache(context,"pair-"+days),hit=await cache.read();
  if(hit)return Response.json(hit,{headers:{"Cache-Control":"private,no-store"}});
  const now=Date.now(),{from,to}=windowDates(days,now),gold=await getPreviewRaw("XAU",context),pt=await getPreviewRaw("XPT",context);
  if([gold,pt].some(r=>!Array.isArray(r?.rows)||!Number.isFinite(Date.parse(r.fetchedAt))||Date.parse(r.fetchedAt)>now+600000||now-Date.parse(r.fetchedAt)>7*DAY))throw Error("raw_history_unavailable");
  const data=compareGoldPlatinum(gold.rows,pt.rows,from,to,days);
  if(!data.latest)return fail("no_common_observations",502);
  const body={version:"v529",symbols:["XAU","XPT"],currency:"USD",unit:"troy oz",generatedAt:new Date().toISOString(),source:"Gold API daily average",basis:"Matched UTC dates, platinum/gold*100; crossing from >=100 to <100 between observations <=7 calendar days apart; not first-ever crossing",dataStatus:{gold:gold.cacheState||"miss",platinum:pt.cacheState||"miss",goldFetchedAt:gold.fetchedAt,platinumFetchedAt:pt.fetchedAt,goldDiagnostic:gold.diagnostic??null,platinumDiagnostic:pt.diagnostic??null},...data};
  if(data.stats&&[gold,pt].every(d=>!d.diagnostic&&d.cacheState!=="stale"))cache.save(body,[gold.fetchedAt,pt.fetchedAt]);
  return Response.json(body,{headers:{"Cache-Control":"private,no-store"}});
 }catch(e){return fail("paired_history_unavailable",502,fromError(e))}
}

