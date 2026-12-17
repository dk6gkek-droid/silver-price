import {assetHost,PRECIOUS} from "../_lib/release-config-v531.js";
import {getPreciousSpot} from "./market-quote-v526.js";
import {getPreviewRaw} from "../_lib/preview-data-v529r.js";
import {PERIODS} from "../_lib/multi-asset-v526.js";
import {getJpySpotFx,getJpyHistory,jpyQuote,jpyHistory} from "../_lib/jp-metals-v539.js";
const reply=(d,status=200)=>Response.json(d,{status,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow"}});
export async function onRequestGet(c){
 if(!assetHost(c))return reply({error:"disabled"},404);
 const p=new URL(c.request.url).searchParams,keys=[...p.keys()],symbol=p.get("symbol"),kind=p.get("kind");
 if(!PRECIOUS.includes(symbol)||!["quote","history"].includes(kind)||new Set(keys).size!==keys.length||keys.some(k=>!(kind==="quote"?["symbol","kind"]:["symbol","kind","currency","days"]).includes(k)))return reply({error:"invalid_request"},400);
 const allowed=new Set(String(c.env?.MULTI_ASSET_HISTORY_SYMBOLS||"").split(",").map(x=>x.trim()));
 if(!c.env?.GOLD_API_KEY||!allowed.has(symbol))return reply({error:"unconfigured"},503);
 try{
  if(kind==="quote"){const [s,f]=await Promise.allSettled([getPreciousSpot(c,symbol),getJpySpotFx(c)]);if(s.status!=="fulfilled")return reply({error:"quote_unavailable"},503);return reply(jpyQuote(symbol,s.value,f.status==="fulfilled"?f.value:null))}
  const text=p.get("days")||"365",days=Number(text),currency=p.get("currency")||"JPY";
  if(!PERIODS.includes(days)||String(days)!==text||!["JPY","USD"].includes(currency))return reply({error:"invalid_request"},400);
  const [raw,fx]=await Promise.all([getPreviewRaw(symbol,c,days),currency==="JPY"?getJpyHistory(c,days):Promise.resolve(null)]);
  const result=jpyHistory(symbol,raw,fx,currency,days);return result.points.length?reply(result):reply({error:"no_observations"},503)
 }catch{return reply({error:"data_unavailable"},503)}
}