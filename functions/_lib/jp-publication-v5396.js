// V53.9.6 — launch withheld until real browser/provider checks pass.
// Enable in a reviewed commit, not by changing the global Korean release switch.
export const JP_PUBLIC=false;
export const JP_QA_SLUGS=Object.freeze(["gold-price","platinum-price","palladium-price","metal-comparison","metal-calculator","metal-investment"]);
const pairs=new Set(JP_QA_SLUGS.filter(s=>s!=="metal-investment"));
export function jpPublic(mode){return JP_PUBLIC&&mode==="live"}
export function jpAlternates(path,publicJp){
 if(!publicJp)return "";
 const slug=path.startsWith("/ja/")?path.slice(4):path.slice(1);
 if(!pairs.has(slug))return "";
 return '<link rel="alternate" hreflang="ja" href="https://silver-today.com/ja/'+slug+'/"><link rel="alternate" hreflang="ko" href="https://silver-today.com/'+slug+'">';
}
export function jpSitemapEntries(body,publicJp){
 if(!publicJp)return "";
 return JP_QA_SLUGS.filter(s=>!body.includes("<loc>https://silver-today.com/ja/"+s+"/</loc>")).map(s=>"  <url><loc>https://silver-today.com/ja/"+s+"/</loc></url>").join("\n");
}
export function applyJpSeo(rw,path,publicJp){
 rw.on('meta[name="robots"]',{element(e){e.setAttribute("content",publicJp?"index,follow":"noindex,nofollow")}});
 const alternates=jpAlternates(path,publicJp);
 if(alternates)rw.on("head",{element(e){e.append(alternates,{html:true})}});
 if(publicJp)rw.on(".jp-qa-notice",{element(e){e.remove()}});
 return rw;
}
export function applyKoAlternates(rw,p,publicJp){
 const tags=jpAlternates(p,publicJp);if(tags)rw.on("head",{element(e){e.append(tags,{html:true})}});return rw;
}
