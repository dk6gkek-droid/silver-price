import {readSnapshot,saveSnapshot,validCurrent} from "../_lib/silver-snapshot-v547.js";
const ONE_HOUR = 60 * 60;

function jsonHeaders(ttl) {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": `public, max-age=${ttl}, s-maxage=${ttl}`
  };
}

export function normalizeQuoteTime(value) {
  if(value==null||value==="")return null;
  const n=typeof value==="number"||/^\d+$/.test(String(value))?Number(value):Date.parse(value);
  const ms=n<1e12?n*1000:n;
  return Number.isFinite(ms)&&ms>0&&ms<=Date.now()+600000?new Date(ms).toISOString():null;
}

export async function fetchWithTimeout(url, options = {}, ms = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCurrent(context) {
  const { env } = context;

  if (!env.GOLD_API_KEY) {
    return Response.json(
      { error: "GOLD_API_KEY is not configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const [silverRes, fxRes] = await Promise.all([
      fetchWithTimeout("https://api.gold-api.com/price/XAG", {
        headers: {
          "x-api-key": env.GOLD_API_KEY,
          "Accept": "application/json"
        },
        cf: { cacheTtl: ONE_HOUR, cacheEverything: true }
      }),
      fetchWithTimeout("https://api.frankfurter.dev/v2/rate/USD/KRW", {
        headers: { "Accept": "application/json" },
        cf: { cacheTtl: ONE_HOUR, cacheEverything: true }
      })
    ]);

    const silverText = await silverRes.text();
    const fxText = await fxRes.text();

    if (!silverRes.ok) {
      return Response.json(
        { error: "silver_upstream_failed", status: silverRes.status, detail: silverText.slice(0, 200) },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!fxRes.ok) {
      return Response.json(
        { error: "fx_upstream_failed", status: fxRes.status, detail: fxText.slice(0, 200) },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    let silver, fx;
    try { silver = JSON.parse(silverText); }
    catch {
      return Response.json(
        { error: "silver_invalid_json", detail: silverText.slice(0, 200) },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    try { fx = JSON.parse(fxText); }
    catch {
      return Response.json(
        { error: "fx_invalid_json", detail: fxText.slice(0, 200) },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const xagUsd = Number(silver.price ?? silver.ask ?? silver.bid ?? silver.value);
    const fxRow=Array.isArray(fx)?fx.find(x=>x?.base==="USD"&&x?.quote==="KRW"):fx;
    const usdKrw=Number(fxRow?.rate??fxRow?.rates?.KRW);
    if(fxRow?.base!=="USD"||(fxRow?.quote!=="KRW"&&!fxRow?.rates?.KRW)||(silver.symbol!=null&&silver.symbol!=="XAG")||(silver.currency!=null&&silver.currency!=="USD"))return Response.json({error:"source_identity_invalid"},{status:502,headers:{"Cache-Control":"no-store"}});

    if (!Number.isFinite(xagUsd) || xagUsd <= 0) {
      return Response.json({ error: "silver_price_missing" }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
    if (!Number.isFinite(usdKrw) || usdKrw <= 0) {
      return Response.json({ error: "fx_rate_missing" }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    return new Response(JSON.stringify({
      xagUsd,
      usdKrw,
      updatedAt: normalizeQuoteTime(silver.updatedAt ?? silver.timestamp),
      fetchedAt: new Date().toISOString(),
      fxDate: typeof fxRow?.date==="string"?fxRow.date:null,
      source: { silver: "Gold API", fx: "Frankfurter" },
      cachePolicy: "1 hour"
    }), { headers: jsonHeaders(ONE_HOUR) });

  } catch (err) {
    const detail = String(err?.message || err);
    return Response.json(
      { error: "current_endpoint_failed", detail },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

// Use the shared snapshot as a durable fallback, without refreshing its original timestamps.
export async function onRequestGet(context) {
  const saved=await readSnapshot(context,"current",Date.now(),true);
  if(saved&&Date.now()-Date.parse(saved.fetchedAt)<ONE_HOUR*1000)
    return Response.json({...saved,snapshotStatus:"cached"},{headers:jsonHeaders(Math.max(1,ONE_HOUR-Math.ceil((Date.now()-Date.parse(saved.fetchedAt))/1000)))});
  const r=await fetchCurrent(context);
  if(r.ok){
    try{
      const d=await r.json();
      if(validCurrent(d)){
        // Never let an older upstream observation replace a more recent saved quote.
        if(saved&&Date.parse(d.updatedAt)<Date.parse(saved.updatedAt))return savedResponse(saved);
        await saveSnapshot(context,"current",d);
        return Response.json({...d,snapshotStatus:"fresh"},{headers:jsonHeaders(ONE_HOUR)});
      }
    }catch{}
  }
  return validCurrent(saved)?savedResponse(saved):Response.json({error:"current_quote_unavailable"},{status:502,headers:{"Cache-Control":"no-store"}});
}
function savedResponse(d){return Response.json({...d,snapshotStatus:"saved"},{headers:{"Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8"}})}
