import {readHomeHistorySnapshot} from "../_lib/home-history-cache-v5510.js";
import {analysisCache} from "../_lib/analysis-cache-v5522.js";
import {rememberComparison} from "../_lib/comparison-initial-v5519.js";
import {assetHost,PRECIOUS} from "../_lib/release-config-v531.js";
import {getRaw} from "./history.js";
import {getPreviewRaw} from "../_lib/preview-data-v529r.js";
import {getChartFx} from "../_lib/chart-fx-v5313.js";
import {PERIODS,windowDates} from "../_lib/multi-asset-v526.js";
import {COMPARE_METALS,buildComparison,validSnapshot} from "../_lib/metal-comparison-v535.js";
const reply=(body,status=200)=>Response.json({version:"v535",...body},{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
export async function onRequestGet(c){
 if(!assetHost(c))return reply({error:"disabled"},404);
 const p=new URL(c.request.url).searchParams,keys=[...p.keys()];
 if(keys.some(k=>!["currency","days"].includes(k))||new Set(keys).size!==keys.length)return reply({error:"invalid_request"},400);
 const currency=p.get("currency")||"KRW",text=p.get("days")||"365",days=Number(text);
 if(!["USD","KRW"].includes(currency)||!PERIODS.includes(days)||String(days)!==text)return reply({error:"invalid_request"},400);
 const allowed=new Set(String(c.env?.MULTI_ASSET_HISTORY_SYMBOLS||"").split(",").map(s=>s.trim()));
 if(!c.env?.GOLD_API_KEY||!PRECIOUS.every(s=>allowed.has(s)))return reply({error:"unconfigured"},503);
 try{
  const cache=analysisCache(c,"ko-"+currency+"-"+days),hit=await cache.read();
  if(hit)return reply(hit);
  const settled=await Promise.allSettled([...COMPARE_METALS.map(s=>s==="XAG"?getRaw("XAG",c.env,c,86400):getPreviewRaw(s,c,days)),currency==="KRW"?getChartFx(c,days):Promise.resolve(null)]);
  const raw=Object.fromEntries(COMPARE_METALS.map((s,i)=>[s,settled[i].status==="fulfilled"?settled[i].value:null])),fx=settled[4].status==="fulfilled"?settled[4].value:null;
  const now=Date.now(),{from,to}=windowDates(days,now);
  if(days<=365&&(!validSnapshot(raw.XAG,"XAG",now)||!raw.XAG.rows.length)){
   const shared=await readHomeHistorySnapshot(c,now);
   if(shared)raw.XAG={...shared,cacheState:"stale"};
  }
  const result=buildComparison(raw,fx,currency,from,to,days,now);
  if(raw.XAG?.cacheState==="stale"&&result.statuses[0].available)result.statuses[0].saved=true;
  rememberComparison(c,result);
  const sources=[...Object.values(raw),...(currency==="USD"?[]:[fx])];
  if(result.state==="complete"&&sources.every(d=>d&&!d.diagnostic&&d.state!=="saved"&&d.state!=="stale"&&d.cacheState!=="stale"))cache.save(result,sources.map(d=>d.fetchedAt));
  return reply(result);
 }catch{return reply({error:"comparison_unavailable"},503)}
}
