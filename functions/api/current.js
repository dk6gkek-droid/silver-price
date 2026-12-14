const ONE_HOUR = 60 * 60;
const ONE_DAY = 24 * 60 * 60;

function jsonHeaders(ttl) {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=${ONE_DAY}, stale-if-error=${7 * ONE_DAY}`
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

export async function onRequestGet(context) {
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
    const usdKrw = Number(
      fx.rate ??
      fx.rates?.KRW ??
      (Array.isArray(fx) ? fx.find(x => x.quote === "KRW")?.rate : undefined)
    );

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
      fxDate: /^\d{4}-\d{2}-\d{2}$/.test(String(fx.date??(Array.isArray(fx)?fx.find(x=>x.quote==="KRW")?.date:"")))?String(fx.date??fx.find(x=>x.quote==="KRW").date):null,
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
