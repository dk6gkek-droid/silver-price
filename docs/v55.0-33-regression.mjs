import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {build} from "../functions/_middleware.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const now=Date.parse("2026-12-30T01:00:00Z"),original=Date.now;
const q={xagUsd:31.1034768,usdKrw:1300,fxDate:"2026-12-28",updatedAt:"2026-12-28T15:01:00Z",fetchedAt:new Date(now).toISOString()};
const paths={home:"index",don:"silver-price-1don",hundred:"silver-price-100g",kg:"silver-price-1kg",bar:"silver-bar-guide"};
const values={home:"1돈(3.75g) 4,875원, 100g 130,000원, 1kg 1,300,000원",don:"1돈(3.75g) 4,875원",hundred:"100g(약 26.67돈) 130,000원",kg:"1kg(1,000g) 1,300,000원",bar:"500g 650,000원, 1kg 1,300,000원"};
const window={},el={};
try{
 Date.now=()=>now;
 vm.runInNewContext(read("price-display-v494.js"),{Date,window,document:{getElementById:()=>el,querySelector:()=>null}});
 for(const [kind,file] of Object.entries(paths)){
  const page=read(file+".html");
  assert.equal(page.match(/id="silverAnswer"/g)?.length,1);
  assert.match(page,/<h1>.*?<\/h1><p class="lead" id="silverAnswer">/);
  assert.ok((kind==="home"?read("app-v31.js"):page).includes('STQuote.updateAnswer("'+kind+'"'));
  const result=build(kind,q).values.silverAnswer;
  assert.ok(result.includes(values[kind]));
  assert.match(result,/^2026-12-29 00:01 한국시간.*환율 기준일은 2026-12-28.*부가세.*판매마진/);
  assert.doesNotMatch(result,/오늘|실시간|KB/);
  window.STQuote.updateAnswer(kind,q);
  assert.equal(el.textContent,result);
  for(const bad of [null,{...q,usdKrw:0},{...q,updatedAt:"2026-12-20T00:00:00Z"},{...q,fxDate:"2025-12-29"}]){
   assert.equal(build(kind,bad).values.silverAnswer,undefined);
   window.STQuote.updateAnswer(kind,bad);
   assert.equal(el.textContent,result);
  }
 }
}finally{Date.now=original}
const pages=[...Object.values(paths),"silver-vs-gold"];
for(const f of pages)assert.doesNotMatch(read(f+".html"),/계산 중|확인 중|로딩 중|연결 중|불러오는 중/);
const updated=[...read("sitemap.xml").matchAll(/<loc>https:\/\/silver-today\.com\/([^<]*)<\/loc><lastmod>2026-12-30<\/lastmod>/g)].map(x=>x[1]||"index");
assert.deepEqual(updated.sort(),[...pages,"silver-break-even"].sort());
console.log("V55.0-33 KST, per-unit prices, SSR/client parity, missing data and 6 modified pages passed");
