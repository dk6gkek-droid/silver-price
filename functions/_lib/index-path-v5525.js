// Only known public documents. Keep query strings for unit, metal and campaign links.
import {isLegacyKo} from "./brand-shell-v532.js";
import {JP_QA_SLUGS,jpPublic} from "./jp-publication-v5396.js";
const info=new Set(["about","contact","data-sources","disclaimer","privacy","terms"]);
export function documentRedirect(request,url,mode,asset,copper){
 if(url.origin!=="https://silver-today.com"||!["GET","HEAD"].includes(request.method))return null;
 const path=url.pathname;
 let target;
 if(["/index","/index.html","/index/"].includes(path))target="/";
 else if(/^\/ja(?:\/index(?:\.html)?)?$/.test(path))target="/ja/";
 else{
  const jp=path.match(/^\/ja\/([a-z0-9-]+)(?:\/index(?:\.html)?)?$/);
  const ko=path.match(/^(\/[a-z0-9-]+)(?:\.html|\/)$/);
  if(jp&&(info.has(jp[1])||jpPublic(mode)&&JP_QA_SLUGS.includes(jp[1])))target="/ja/"+jp[1]+"/";
  if(ko&&(isLegacyKo(ko[1])||asset&&mode==="live"&&(ko[1]!=="/copper-price"||copper)))target=ko[1];
 }
 if(!target||path===target)return null;
 return new Response(null,{status:308,headers:{Location:url.origin+target+url.search,"Cache-Control":"private, no-store"}});
}
