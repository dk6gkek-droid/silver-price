// V55.0-09: apply security to final responses, cache only exact reviewed static assets.
const CODE=new Set([
 "/app-v31.js",
 "/brand-unified-v532.css",
 "/copper-editorial-v528.css",
 "/copper-price-v528.js",
 "/copper-price-v529r6.js",
 "/gold-price-v527.js",
 "/home-history-v5507.js",
 "/home-metals-v536.css",
 "/home-metals-v536.js",
 "/home-v40.js",
 "/home-v42.js",
 "/home-v5507.css",
 "/ja/assets-v509.css",
 "/ja/assets-v509.js",
 "/ja/calculator-v5393.css",
 "/ja/calculator-v5393.js",
 "/ja/compare-v504.css",
 "/ja/compare-v504.js",
 "/ja/comparison-v5392.css",
 "/ja/comparison-v5392.js",
 "/ja/dealer-v518.css",
 "/ja/etf-v507.css",
 "/ja/etf-v507.js",
 "/ja/history-v500.js",
 "/ja/home-v498.js",
 "/ja/investment-v5394.css",
 "/ja/investment-v5394.js",
 "/ja/japan-v498.css",
 "/ja/metals-v539.css",
 "/ja/metals-v539.js",
 "/ja/overview-v5395.js",
 "/ja/risk-v508.css",
 "/ja/risk-v508.js",
 "/ja/shell-v5395.css",
 "/ja/tools-v499.js",
 "/ja/unit-tools-v505.css",
 "/ja/unit-tools-v505.js",
 "/longterm-display-v547.js",
 "/market-editorial-v527.css",
 "/metal-calculator-v537.css",
 "/metal-calculator-v537.js",
 "/metal-comparison-v535.css",
 "/metal-comparison-v535.js",
 "/metal-investment-v538.css",
 "/metal-investment-v538.js",
 "/navigation-v495.js",
 "/palladium-editorial-v530.css",
 "/palladium-price-v530.js",
 "/platinum-compare-v529.js",
 "/platinum-editorial-v529.css",
 "/platinum-price-v529.js",
 "/price-display-v494.js",
 "/styles.css",
 "/quote-check-v5528.js",
    "/holding-v5536.js",
    "/quote-compare-v5535.css",
    "/quote-compare-v5535.js",
 "/unit-tools-v496.js"
]);
const IMAGE=new Set([
 "/assets/share-gold-price-v5343.png",
 "/assets/share-palladium-price-v5343.png",
 "/assets/share-platinum-price-v5343.png"
]);
export const SECURITY_HEADERS=Object.freeze({
 "X-Content-Type-Options":"nosniff",
 "X-Frame-Options":"SAMEORIGIN",
 "Referrer-Policy":"strict-origin-when-cross-origin",
 "Permissions-Policy":"camera=(), microphone=(), geolocation=()"
});
export const HSTS="max-age=2592000"; // 30-day initial policy; no includeSubDomains/preload.
export const STATIC_CODE_TTL=300,STATIC_IMAGE_TTL=3600;
export function approvedStaticTTL(path){return CODE.has(path)?STATIC_CODE_TTL:IMAGE.has(path)?STATIC_IMAGE_TTL:0}
const isHTML=h=>/^text\/html(?:;|$)/i.test(h);
const isJS=h=>/^(?:text\/javascript|application\/javascript|application\/x-javascript|text\/ecmascript|application\/ecmascript)(?:;|$)/i.test(h);
function correctType(path,type){return CODE.has(path)?(path.endsWith(".css")?/^text\/css(?:;|$)/i.test(type):isJS(type)):IMAGE.has(path)&&/^image\//i.test(type)}
function sensitive(req,h){return ["authorization","cookie","range"].some(k=>req.headers.has(k))||h.has("set-cookie")||/\b(?:private|no-store)\b/i.test(h.get("cache-control")||"")||/^(?:\s*\*\s*)$/.test(h.get("vary")||"")||/\b(?:cookie|authorization)\b/i.test(h.get("vary")||"")}
export function responsePolicy(request,response){
 const url=new URL(request.url),path=url.pathname,h=new Headers(response.headers),type=h.get("content-type")||"";
 for(const [key,value] of Object.entries(SECURITY_HEADERS))if(!h.has(key))h.set(key,value);
 if(url.protocol==="https:"&&url.hostname==="silver-today.com"&&!h.has("strict-transport-security"))h.set("Strict-Transport-Security",HSTS);
 const preserve=/\bno-transform\b/i.test(h.get("cache-control")||"")?", no-transform":"";
 const method=request.method,read=method==="GET"||method==="HEAD",api=/^\/api(?:\/|$)/i.test(path),ttl=approvedStaticTTL(path);
 // Preserve API and diagnostic cache contracts verbatim. API freshness remains upstream-controlled.
 if(!api){
  if(isHTML(type)&&response.status>=200&&response.status<300){h.set("Cache-Control","private, no-store"+preserve)}
  else if(response.status>=400){h.set("Cache-Control","private, no-store"+preserve)}
  else if(read&&url.hostname==="silver-today.com"&&url.protocol==="https:"&&ttl&&(response.status===200||response.status===304)&&!sensitive(request,h)&&(response.status===304?(!type||correctType(path,type)):correctType(path,type))){
   h.set("Cache-Control","public, max-age="+ttl+", must-revalidate"+preserve);
  }
 }
 // Preserve response contracts except explicit preview indexing and direct 404 handling.
 const direct404=read&&isHTML(type)&&response.status===200&&/^\/404(?:\.html|\/)?$/.test(path);
 if(isHTML(type)&&/^(?:[a-z0-9-]+\.)?silver-price\.pages\.dev$/.test(url.hostname))h.set("X-Robots-Tag","noindex, nofollow");
 else if(isHTML(type)&&(direct404||response.status===404))h.set("X-Robots-Tag","noindex, follow");
 const status=direct404?404:response.status;
 if(direct404){h.set("Cache-Control","private, no-store");h.delete("ETag");}
 const noBody=method==="HEAD"||[204,205,304].includes(status);
 return new Response(noBody?null:response.body,{status,statusText:direct404?"Not Found":response.statusText,headers:h});
}
