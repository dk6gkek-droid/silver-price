import {analysisCache} from "../_lib/analysis-cache-v5522.js";
import {fromError,tagged} from "../_lib/diagnostics-v529r2.js";
// V52.6 opt-in preview: reuse legacy raw and FX caches without modifying legacy APIs.
import {previewHost,getPreviewRaw} from "../_lib/preview-data-v529r.js";
import {getChartFx} from "../_lib/chart-fx-v5313.js";
import {DAY,ASSETS,SYMBOLS,PERIODS,windowDates,localSeries,summarize,sampleRows} from "../_lib/multi-asset-v526.js";
import {PRECIOUS} from "../_lib/release-config-v531.js";
const fail=(error,status,diagnostic=null)=>Response.json({version:"v526",error,...(diagnostic?{diagnostic}:{})},{status,headers:{"Cache-Control":"no-store"}});
export async function onRequestGet(context){
 const env=context.env||{};
 if(!previewHost(context))return fail("preview_disabled",404);
 const p=new URL(context.request.url).searchParams;
 // Ignore recognized tracking metadata only. Strict market arguments stay validated.
 const keys=[...p.keys()].filter(k=>!/^utm_(source|medium|campaign|term|content|id)$/.test(k));
 if(keys.some(k=>!["symbol","currency","days"].includes(k))||new Set(keys).size!==keys.length)return fail("invalid_request",400);
 const symbol=p.get("symbol"),currency=p.get("currency")||"KRW",dayText=p.get("days")||"365",days=Number(dayText);
 if(!PRECIOUS.includes(symbol)||!["USD","KRW"].includes(currency)||!PERIODS.includes(days)||String(days)!==dayText)return fail("invalid_asset_currency_period",400);
 if(!ASSETS[symbol].nativeUnit)return fail("unit_unverified",409);
 const allowed=new Set(String(env.MULTI_ASSET_HISTORY_SYMBOLS||"").split(",").map(s=>s.trim()).filter(s=>SYMBOLS.includes(s)));
 if(!allowed.has(symbol))return fail("history_not_enabled_for_symbol",403);
 if(!env.GOLD_API_KEY)return fail("history_unconfigured",503);
 try{
  const cache=analysisCache(context,"asset-"+symbol+"-"+currency+"-"+days),hit=await cache.read();
  if(hit)return Response.json(hit,{headers:{"Cache-Control":"private,no-store"}});
  const now=Date.now(),{from,to}=windowDates(days,now);
  const scoped=async(source,job)=>{try{return await job()}catch(e){if(e?.diagnostic)throw e;throw tagged(source,"unknown")}};
  const [raw,fx]=await Promise.all([scoped("history",()=>getPreviewRaw(symbol,context,days)),currency==="KRW"?scoped("fx",()=>getChartFx(context,days)):Promise.resolve({rows:[],state:"not_required",fetchedAt:null})]);
  const t=Date.parse(raw?.fetchedAt);
  if(!Array.isArray(raw?.rows)||!Number.isFinite(t)||t>now+600000||now-t>7*DAY)throw tagged("history","invalid_cache");
  const s=localSeries(symbol,raw.rows,fx.rows,currency,from,to),stats=summarize(s.rows,from,to);
  if(!s.rows.length)return fail("no_valid_observations",503,{source:currency==="KRW"?"fx":"history",code:"no_observations",upstreamStatus:null});
  const body={version:"v526",symbol,currency,unit:s.unit,basis:"Daily average reference prices in native unit; KRW conversion uses same UTC-date USD/KRW rate, no forward fill; price change only, excludes fees and income",generatedAt:new Date().toISOString(),source:{price:"Gold API",fx:currency==="KRW"?"Frankfurter":null},dataStatus:{price:raw.cacheState||"miss",priceFetchedAt:raw.fetchedAt,fx:fx.state,fxFetchedAt:fx.fetchedAt??null,priceDiagnostic:raw.diagnostic??null,fxDiagnostic:fx.diagnostic??null},quality:s.quality,...stats,sampling:days<=370?"daily":"last matched observation each month plus first",points:sampleRows(s.rows,days)};
  if(stats.period.complete&&!raw.diagnostic&&!fx.diagnostic&&raw.cacheState!=="stale"&&fx.state!=="saved"&&fx.state!=="stale")cache.save(body,currency==="USD"?[raw.fetchedAt]:[raw.fetchedAt,fx.fetchedAt]);
  return Response.json(body,{headers:{"Cache-Control":"private,no-store"}});
 }catch(e){return fail("asset_history_unavailable",503,fromError(e))}
}

