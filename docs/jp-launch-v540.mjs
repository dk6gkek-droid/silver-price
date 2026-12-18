// Run from the repository root with Node 24 and html-rewriter-wasm 0.4.1 installed in a test environment.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HTMLRewriter as Wasm} from "html-rewriter-wasm";
import {releaseRequest} from "../functions/_lib/release-v531.js";
import {JP_QA_SLUGS as slugs} from "../functions/_lib/jp-publication-v5396.js";
globalThis.HTMLRewriter=class{
 handlers=[];
 on(...args){this.handlers.push(args);return this}
 async transform(r){
  const chunks=[],rw=new Wasm(b=>chunks.push(Buffer.from(b)));
  try{
   for(const args of this.handlers)rw.on(...args);
   await rw.write(new Uint8Array(await r.arrayBuffer()));
   await rw.end();
   return new Response(Buffer.concat(chunks),{headers:r.headers});
  }finally{rw.free()}
 }
};
const origin="https://silver-today.com";
async function run(path,mode,method="GET"){
 const env={MULTI_ASSET_RELEASE_MODE:mode,MULTI_ASSET_PREVIEW_ENABLED:"1",MULTI_ASSET_HISTORY_SYMBOLS:"XAU,XPT,XPD",GOLD_API_KEY:"test",COPPER_DB:{}};
 const request=new Request((mode==="preview"?"https://test.silver-price.pages.dev":origin)+path,{method});
 const file=path.split("?")[0].slice(1);
 return releaseRequest({request,env},async()=>new Response(method==="HEAD"?null:readFileSync(file+(file.endsWith("/")?"index.html":file.endsWith(".xml")?"":".html")),{headers:{"Content-Type":file.endsWith(".xml")?"application/xml":"text/html","X-Robots-Tag":"noindex"}}));
}
assert.equal(slugs.length,6);
for(const mode of ["live","preview","stage","off"]){
 const live=mode==="live";
 const info=await (await run("/release-info.json",mode)).json();
 assert.equal(info.japanPublication,live?"index-enabled":"held-qa");
 assert.equal(info.japanAds,"disabled");
 const sitemap=await (await run("/sitemap.xml",mode)).text();
 const locs=Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
 assert.equal(locs.length,new Set(locs).size);
 for(const slug of slugs){
  const path="/ja/"+slug+"/",url=origin+path;
  assert.equal(locs.includes(url),live);
  for(const method of ["GET","HEAD"]){
   const r=await run(path,mode,method);
   assert.equal(r.status,mode==="off"?404:200);
   assert.equal(r.headers.has("x-robots-tag"),!live);
   if(method==="HEAD"||mode==="off")continue;
   const body=await r.text();
   assert.ok(body.includes('rel="canonical" href="'+url+'"'));
   assert.ok(body.includes('name="robots" content="'+(live?"index,follow":"noindex,nofollow")+'"'));
   assert.equal(/確認版|公開前/.test(body),!live);
   assert.doesNotMatch(body,/adsbygoogle|googletagmanager|google-analytics/i);
   for(const m of body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))JSON.parse(m[1]);
   const paired=live&&slug!=="metal-investment";
   const ko=await (await run("/"+slug,mode)).text();
   for(const html of [body,ko]){
    assert.equal((html.match(/hreflang=/g)||[]).length,paired?2:0);
    if(paired)for(const [lang,href] of [["ja",url],["ko",origin+"/"+slug]])assert.ok(html.includes('hreflang="'+lang+'" href="'+href+'"'));
   }
  }
 }
 if(live){
  for(const path of ["/ja/","/ja/privacy/","/ja/data-sources/","/ja/terms/","/ja/about/","/ja/disclaimer/"]){
   const html=await (await run(path,mode)).text();
   assert.doesNotMatch(html,/確認版|公開前|adsbygoogle|googletagmanager/);
   for(const s of slugs)assert.ok(html.includes('href="/ja/'+s+'/"'));
  }
 }
 console.log(mode,locs.length,"unique sitemap entries; route checks passed");
}
