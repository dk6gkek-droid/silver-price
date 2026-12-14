// V52.6 opt-in preview: reuse legacy raw and FX caches without modifying legacy APIs.
import {getRaw} from "./history.js";
import {fxData} from "./market-history.js";
import {DAY,ASSETS,SYMBOLS,PERIODS,windowDates,localSeries,summarize,sampleRows} from "../_lib/multi-asset-v526.js";
const fail=(error,status)=>Response.json({version:"v526",error},{status,headers:{"Cache-Control":"no-store"}});
const inFlight=new Map();
async function rawOnce(symbol,context){
 if(inFlight.has(symbol))return inFlight.get(symbol);
 const p=getRaw(symbol,context.env,context,86400);
 inFlight.set(symbol,p);try{return await p}finally{inFlight.delete(symbol)}
}
export async function onRequestGet(context){
 const env=context.env||{};
 if(env.MULTI_ASSET_PREVIEW_ENABLED!=="1")return fail("preview_disabled",404);
 const p=new URL(context.request.url).searchParams,keys=[...p.keys()];
 if(keys.some(k=>!["symbol","currency","days"].includes(k))||new Set(keys).size!==keys.length)return fail("invalid_request",400);
 const symbol=p.get("symbol"),currency=p.get("currency")||"KRW",dayText=p.get("days")||"365",days=Number(dayText);
 if(!SYMBOLS.includes(symbol)||!["USD","KRW"].includes(currency)||!PERIODS.includes(days)||String(days)!==dayText)return fail("invalid_asset_currency_period",400);
 if(!ASSETS[symbol].nativeUnit)return fail("unit_unverified",409);
 const allowed=new Set(String(env.MULTI_ASSET_HISTORY_SYMBOLS||"").split(",").map(s=>s.trim()).filter(s=>SYMBOLS.includes(s)));
 if(!allowed.has(symbol))return fail("history_not_enabled_for_symbol",403);
 if(!env.GOLD_API_KEY)return fail("history_unconfigured",503);
 try{
  const now=Date.now(),{from,to}=windowDates(days,now);
  const raw=await rawOnce(symbol,context),t=Date.parse(raw?.fetchedAt);
  if(!Array.isArray(raw?.rows)||!Number.isFinite(t)||t>now+600000||now-t>7*DAY)throw Error("history_unavailable");
  const fx=currency==="KRW"?await fxData():{rows:[],state:"not_required",fetchedAt:null};
  const s=localSeries(symbol,raw.rows,fx.rows,currency,from,to),stats=summarize(s.rows,from,to);
  if(!s.rows.length)return fail("no_valid_observations",502);
  return Response.json({version:"v526",symbol,currency,unit:s.unit,basis:"Daily average reference prices in native unit; KRW conversion uses same UTC-date USD/KRW rate, no forward fill; price change only, excludes fees and income",generatedAt:new Date().toISOString(),source:{price:"Gold API",fx:currency==="KRW"?"Frankfurter":null},dataStatus:{price:raw.cacheState||"miss",priceFetchedAt:raw.fetchedAt,fx:fx.state,fxFetchedAt:fx.fetchedAt??null},quality:s.quality,...stats,sampling:days<=370?"daily":"last matched observation each month plus first",points:sampleRows(s.rows,days)},{headers:{"Cache-Control":"private,no-store"}});
 }catch{return fail("asset_history_unavailable",502)}
}
