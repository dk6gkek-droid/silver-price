import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {releaseRequest} from "../functions/_lib/release-v531.js";
import {responsePolicy} from "../functions/_lib/response-policy-v5509.js";
const origin="https://silver-today.com",read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const files=new Set(JSON.parse(read("scripts/public-files.json")).publicFiles);
const live={GOLD_API_KEY:"fixture",MULTI_ASSET_HISTORY_SYMBOLS:"XAU,XPT,XPD",MULTI_ASSET_RELEASE_MODE:"live",COPPER_DB:{}};
const withCopper={...live,COPPER_PUBLIC_APPROVED:"1",GOLDPRICE_DEV_KEY:"fixture"};
const local=p=>p.endsWith("/")?p.slice(1)+"index.html":p.slice(1)+".html";
const attr=(tag,n)=>tag.match(new RegExp('\\b'+n+'=["\x27]([^"\x27]+)["\x27]',"i"))?.[1];
const tags=(s,t)=>s.match(new RegExp("<"+t+"\\b[^>]*>","gi"))||[];
// Exercise the release handlers responsible for head metadata. Ignore unrelated body rewrites.
globalThis.HTMLRewriter=class {
 handlers=[];
 on(sel,h){this.handlers.push([sel,h]);return this}
 async transform(r){
  let html=await r.text();
  for(const [sel,h] of this.handlers){
   if(sel==="head")h.element({append:s=>{html=html.replace("</head>",()=>s+"</head>")}});
   if(sel==='meta[name="robots"]')h.element({setAttribute:(key,value)=>{
    html=html.replace(/<meta name="robots"[^>]*>/gi,t=>t.replace(/content="[^"]*"/,'content="'+value+'"'));
   }});
  }
  return new Response(html,{headers:r.headers});
 }
};
async function request(p,env=live,method="GET",host=origin,source="fixture"){
 const request=new Request(host+p,{method});
 const r=await releaseRequest({request,env},()=>new Response(source,{headers:{"content-type":p==="/sitemap.xml"?"application/xml":"text/html"}}));
 return responsePolicy(request,r);
}
async function sitemap(env){
 const xml=await (await request("/sitemap.xml",env,"GET",origin,read("sitemap.xml"))).text();
 const paths=[...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([,href])=>{
  const {pathname}=new URL(href);assert.equal(href,origin+pathname);return pathname;
 });
 assert.equal(new Set(paths).size,paths.length);
 return paths;
}
const paths=await sitemap(withCopper),limited=await sitemap(live);
assert.deepEqual(paths.filter(p=>p!=="/copper-price"),limited);
assert.equal(paths.length,42);
assert.equal((await sitemap({})).length,29);
assert.match(read("robots.txt"),/^Sitemap: https:\/\/silver-today\.com\/sitemap.xml$/m);
const titles=new Set(),pairs=new Map();
let redirects=0;
for(const p of paths){
 assert.ok(files.has(local(p)),p);
 const page=await request(p,withCopper,"GET",origin,read(local(p)));
 assert.equal(page.status,200,p);
 assert.doesNotMatch(page.headers.get("x-robots-tag")||"",/noindex|none/i);
 const h=await page.text(),head=h.split("</head>")[0],links=tags(head,"link");
 assert.deepEqual(links.filter(x=>attr(x,"rel")==="canonical").map(x=>attr(x,"href")),[origin+p],p);
 for(const tag of tags(head,"meta"))if(["robots","googlebot"].includes(attr(tag,"name")))assert.doesNotMatch(attr(tag,"content"),/noindex|none/i,p);
 const title=head.match(/<title>([^<]+)<\/title>/i)?.[1];
 assert.ok(title&&!titles.has(title),p);titles.add(title);
 assert.equal(tags(h,"h1").length,1,p);
 const alternates=links.filter(x=>attr(x,"hreflang")).map(x=>[attr(x,"hreflang"),attr(x,"href")]).sort();
 if(alternates.length)pairs.set(origin+p,alternates);
 const aliases=p==="/"?["/index","/index.html"]:p.startsWith("/ja/")?[p.slice(0,-1),p+"index",p+"index.html"]:[p+".html",p+"/"];
 for(const alias of aliases)for(const method of ["GET","HEAD"]){
  const q="?metal=XAU&utm_source=test%20query";
  const r=await request(alias+q,withCopper,method);
  assert.equal(r.status,308,alias);assert.equal(r.headers.get("Location"),origin+p+q);redirects++;
 }
}
for(const [href,rows] of pairs){
 assert.equal(rows.length,2);assert.ok(rows.some(([,u])=>u===href));
 for(const [,target] of rows)assert.deepEqual(pairs.get(target),rows,href);
}
assert.equal(pairs.size,24);
for(const p of ["/api/history","/unknown.html","/404.html","/ja/silver-risk/index.html","/assets/foo.js","/docs/example.html"]){
 assert.equal((await request(p)).headers.get("Location"),null,p);
}
assert.equal((await request("/gold-price.html",{})).status,404);
assert.equal((await request("/copper-price.html",live)).status,404);
assert.equal((await request("/silver-risk.html",live,"POST")).headers.get("Location"),null);
assert.equal((await request("/silver-risk.html",live,"GET","https://test.silver-price.pages.dev")).headers.get("Location"),null);
let count=0;
for(const slug of ["silver-investment","silver-etf","silver-break-even"]){
 const h=read(slug+".html").split("<main")[1].split("</main>")[0];
 for(const a of tags(h,"a")){
  const href=attr(a,"href");
  if(!href?.startsWith("/")||!href.includes("#"))continue;
  const [target,id]=href.split("#");
  assert.ok(paths.includes(target)&&read(local(target)).includes('id="'+id+'"'),href);count++;
 }
 assert.ok(read("sitemap.xml").includes("/"+slug+"</loc><lastmod>"+(slug==="silver-break-even"?"2026-12-30":"2026-12-29")+"</lastmod>"));
}
assert.ok(count>=7);
console.log("V55.0-25 fixtures passed:",paths.length,"URLs,",redirects,"alias checks,",pairs.size/2,"language pairs,",count,"fragment links");
