// V53.1: explicit release switches; production disabled by default.
export const METALS=Object.freeze([["gold-price","금"],["copper-price","구리"],["platinum-price","백금"],["palladium-price","팔라듐"]]);
export const PRECIOUS=Object.freeze(["XAU","XPT","XPD"]);
export function isPreview(c){try{return c.env?.MULTI_ASSET_PREVIEW_ENABLED==="1"&&/^[a-z0-9-]+\.silver-price\.pages\.dev$/.test(new URL(c.request.url).hostname)}catch{return false}}
export function releaseMode(c){
 if(isPreview(c))return "preview";
 try{
  if(new URL(c.request.url).hostname!=="silver-today.com")return "off";
  const e=c.env||{},allowed=new Set(String(e.MULTI_ASSET_HISTORY_SYMBOLS||"").split(",").map(s=>s.trim()));
  if(!["stage","live"].includes(e.MULTI_ASSET_RELEASE_MODE)||!e.GOLD_API_KEY||!e.COPPER_DB||!PRECIOUS.every(s=>allowed.has(s)))return "off";
  return e.MULTI_ASSET_RELEASE_MODE;
 }catch{return "off"}
}
export function assetHost(c){return releaseMode(c)==="off"?null:new URL(c.request.url).hostname}
export function normalizedPath(p){return p.replace(/\/$/,"").replace(/\.html$/,"")||"/"}

// Copper's separate provider terms must not delay the other metals.
export function copperAllowed(c){const mode=releaseMode(c);return mode==="preview"||(["stage","live"].includes(mode)&&c.env?.COPPER_PUBLIC_APPROVED==="1"&&!!c.env?.GOLDPRICE_DEV_KEY?.trim())}
export function visibleMetals(c){return METALS.filter(([p])=>p!=="copper-price"||copperAllowed(c))}
