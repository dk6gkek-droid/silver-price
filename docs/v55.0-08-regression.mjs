import assert from "node:assert/strict";
import {readFileSync,writeFileSync,readdirSync,existsSync,statSync,symlinkSync,mkdirSync,mkdtempSync,rmSync,copyFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join,dirname,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {blockedPrivatePath,privateNotFound} from "../functions/_lib/private-path-v5508.js";
import {releaseRequest} from "../functions/_lib/release-v531.js";
const root=fileURLToPath(new URL("../",import.meta.url)),read=p=>readFileSync(join(root,p),"utf8");
let checks=0;async function test(label,fn){await fn();checks++;console.log("PASS "+label)}
const deny=["/assets/gold-silver-ratio-20y.csv","/assets/gold-silver-ratio-20y.png","/assets/gold-silver-ratio-20y-v49.svg","/Pictures","/Pictures/","/pIcTuReS/Screenshots/a.png","/%50ictures/a.png","/%2550ictures/a.png","//Pictures///a.png","/Pictures%2fa.png","/Pictures%5ca.png","/pictures./a.png","/pictures%20/a.png","/docs/a.md","/DOCS","/docs%252Fa.md","/sql/migration.sql","/scripts/public-files.json","/functions/_lib/code.js","/dist/index.html","/node_modules/package/index.js","/.git/config","/.github/workflows/ci.yml","/.env","/.dev.vars","/api/../.git/config","/API_SETUP.md","/V40_PATCH_NOTES.MD","/local.log","/a.pem","/local.zip","/backup.ps1","/_headers","/_routes.json","/_redirects","/a%00.js","/%ZZ","/docs;anything/a.html","/a%2525252525252ebak","/assets/desktop.ini"];
for(const p of deny)await test("private path denied "+p,()=>assert.equal(blockedPrivatePath(p),true));
const allow=["/","/index.html","/ja/","/ja/gold-price/","/assets/share-gold-price-v5343.png","/app-v31.js","/home-history-v5507.js","/api/current","/api/history","/api/premium","/api/metal-comparison-v535","/ads.txt","/robots.txt","/sitemap.xml","/release-info.json","/market-preview-v529r"];
for(const p of allow)await test("public/controlled route preserved "+p,()=>assert.equal(blockedPrivatePath(p),false));
const modes=[{host:"silver-today.com",env:{}},{host:"silver-today.com",env:{MULTI_ASSET_RELEASE_MODE:"live",GOLD_API_KEY:"fixture",COPPER_DB:{},MULTI_ASSET_HISTORY_SYMBOLS:"XAU,XPT,XPD"}},{host:"audit.silver-price.pages.dev",env:{MULTI_ASSET_PREVIEW_ENABLED:"1"}}];
for(const mode of modes)await test("real release handler blocks private paths for "+mode.host+" "+JSON.stringify(Object.keys(mode.env)),async()=>{
 for(const p of ["/Pictures/a.png","/docs/test.md","/sql/test.sql","/API_SETUP.md","/scripts/public-files.json","/.env"]){
  for(const method of ["GET","HEAD"]){
   let next=0;const r=await releaseRequest({request:new Request("https://"+mode.host+p,{method}),env:mode.env},()=>{next++;return new Response("unexpected")});
   assert.equal(next,0);assert.equal(r.status,404);assert.equal(r.headers.get("Cache-Control"),"private,no-store");assert.equal(r.headers.get("X-Robots-Tag"),"noindex, nofollow");assert.equal(await r.text(),method==="HEAD"?"":"Not Found");
  }
 }
});
await test("real legacy public static and API routes still delegate",async()=>{
 const mode=modes[1];for(const p of ["/","/app-v31.js","/api/current","/api/history","/ads.txt","/robots.txt"]){
  let count=0;const r=await releaseRequest({request:new Request("https://"+mode.host+p),env:mode.env},()=>{count++;return new Response("fixture",{headers:{"Content-Type":"text/plain"}})});
  assert.equal(count,1,p);assert.equal(r.status,200,p);assert.equal(await r.text(),"fixture",p)
 }
});
await test("HEAD generic private response is empty",async()=>assert.equal(await privateNotFound("HEAD").text(),""));
const manifest=JSON.parse(read("scripts/public-files.json")).publicFiles;
await test("manifest is unique and covers all current public assets",()=>{
 assert.equal(new Set(manifest).size,manifest.length);for(const p of ["index.html","ja/index.html","home-history-v5507.js","_headers","_routes.json","ads.txt","robots.txt","sitemap.xml"])assert.ok(manifest.includes(p));
 assert.ok(manifest.every(p=>!/(?:^|\/)(Pictures|docs|sql|scripts|functions|dist)(?:\/|$)|\.(?:md|mjs|sql|ini)$/i.test(p)))
});
await test("all static routes go through middleware",()=>assert.deepEqual(JSON.parse(read("_routes.json")),{version:1,include:["/*"],exclude:[]}));
await test("ignore patterns protect screenshot and local secrets",()=>{const x=read(".gitignore");for(const p of ["Pictures/","Screenshots/",".env",".dev.vars","dist/"])assert.ok(x.split("\n").includes(p))});
const temp=mkdtempSync(join(tmpdir(),"silver-v5508-"));
function put(p,v){mkdirSync(dirname(join(temp,p)),{recursive:true});writeFileSync(join(temp,p),v)}
function exec(){return spawnSync(process.execPath,["scripts/build-public.mjs"],{cwd:temp,encoding:"utf8"})}
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[relative(join(temp,"dist"),join(dir,e.name)).replaceAll("\\","/")])}
try{
 for(const p of ["scripts/build-public.mjs","scripts/public-files.json","functions/_lib/private-path-v5508.js"])put(p,read(p));
 for(const p of manifest)put(p,"approved fixture "+p);
 for(const p of ["Pictures/private.png","docs/internal.md","sql/example.sql","functions/api/current.js","scripts/private.json",".env","backup.zip","unreviewed.html","assets/unreviewed.png","ja/unreviewed.html"])put(p,"private fixture");
 await test("build copies exactly manifest, never incidental files",()=>{const b=exec();assert.equal(b.status,0,b.stderr);assert.deepEqual(walk(join(temp,"dist")).sort(),[...manifest].sort());assert.equal(readFileSync(join(temp,"dist/index.html"),"utf8"),"approved fixture index.html")});
 await test("rebuild removes stale output",()=>{writeFileSync(join(temp,"dist/stale.md"),"old");assert.equal(exec().status,0);assert.equal(existsSync(join(temp,"dist/stale.md")),false)});
 await test("missing source fails without replacing prior valid output",()=>{rmSync(join(temp,"index.html"));assert.notEqual(exec().status,0);assert.ok(existsSync(join(temp,"dist/index.html")));put("index.html","approved fixture index.html")});
 await test("source symlink rejected",()=>{rmSync(join(temp,"index.html"));symlinkSync(join(temp,".env"),join(temp,"index.html"));assert.notEqual(exec().status,0);rmSync(join(temp,"index.html"));put("index.html","approved fixture index.html")});
 await test("parent directory symlink rejected",()=>{rmSync(join(temp,"assets"),{recursive:true});mkdirSync(join(temp,"hidden"));for(const p of manifest.filter(p=>p.startsWith("assets/")))writeFileSync(join(temp,"hidden",p.slice(7)),"internal");symlinkSync(join(temp,"hidden"),join(temp,"assets"));assert.notEqual(exec().status,0);rmSync(join(temp,"assets"));for(const p of manifest.filter(p=>p.startsWith("assets/")))put(p,"approved")});
 await test("private or traversal manifest injection fails",()=>{for(const p of ["Pictures/private.png","docs/internal.md","../outside.html","scripts/private.json",".env","assets/../.env"]){put("scripts/public-files.json",JSON.stringify({publicFiles:[...manifest,p]}));assert.notEqual(exec().status,0,p)}put("scripts/public-files.json",read("scripts/public-files.json"))});
 await test("output symlink refused",()=>{rmSync(join(temp,"dist"),{recursive:true});symlinkSync(join(temp,"hidden"),join(temp,"dist"));assert.notEqual(exec().status,0);assert.ok(existsSync(join(temp,"hidden")))});
}finally{rmSync(temp,{recursive:true,force:true})}
console.log(checks+" V55.0-08 checks passed; local real release handler and synthetic filesystem, no deployment.");
