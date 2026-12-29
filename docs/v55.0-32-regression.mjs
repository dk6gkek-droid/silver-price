import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {build} from "../functions/_middleware.js";
import {overviewHTML} from "../functions/_lib/home-overview-v536.js";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const now=Date.parse("2026-12-29T16:00:00Z");
const iso=t=>new Date(t).toISOString();
const q={xagUsd:42.1421,usdKrw:1337.5678,updatedAt:iso(now),fetchedAt:iso(now),fxDate:"2026-12-29"};
const bank={mode:"actual",quoteAt:"2026-12-29T16:01:00+09:00",fetchedAt:iso(now),theoretical1kg:1000000,customerBuy:1309000,customerSell:930000,premiumPct:30.9,roundTripGapPct:(1-930/1309)*100};
const saved=Date.now;
try{
 Date.now=()=>now;
 const window={};
 vm.runInNewContext(file("price-display-v494.js"),{window,Date});
 const api=window.STQuote;
 assert.equal(api.fxWon(1337.5),"1,337.50원");
 for(const d of [bank,{...bank,mode:"estimate",termsValidThrough:"2027-06-20",fxDate:q.fxDate}]){
  const ref=d.mode==="actual"?"12/29 KB 고시 기준가 대비":"12/30 국제 환산가 대비 · 예상";
  assert.equal(api.labels(api.premium(d,q)).reference,ref);
  const v=build("home",q,d).values;
  assert.equal(v.usdKrw,api.fxWon(q.usdKrw));
  assert.equal(v.usdKrw,"1,337.57원");
  assert.equal(v.price1kg,Math.round(q.xagUsd*q.usdKrw/31.1034768*1000).toLocaleString("ko-KR")+"원");
  assert.equal(v.heroPctBasis,ref);
  assert.equal(v.premiumPctBasis,ref);
  assert.equal(v.premiumPct,"+30.90%");
  assert.equal(build("kg",q,d).values.gapBasis,ref);
  assert.equal(build("bar",q,d).values.pbPctBasis,ref);
  for(const k of ["kg","don","hundred"])assert.match(build(k,q,d).values.src,/1,337\.57원/);
 }
 const aged=age=>({...q,updatedAt:iso(now-age)});
 for(const [age,hidden] of [[10799999,true],[10800000,false],[86400001,false]]){
  const html=overviewHTML({XAG:{...aged(age),priceUsd:q.xagUsd,fx:{usdKrw:q.usdKrw,date:q.fxDate}}},now);
  assert.equal(html.split("</article>")[0].includes('data-hm="age" hidden'),hidden);
  assert.match(html,/1,337.57원/);
 }
 const nodes={},node=k=>nodes[k]??={};
 const card={getAttribute:()=>JSON.stringify(aged(10800000)),querySelector:node};
 let update,tick;
 vm.runInNewContext(file("home-metals-v536.js"),{Date,window:{addEventListener:(e,f)=>update=f},setInterval:f=>tick=f,
  document:{getElementById:()=>({querySelector:k=>k==="#hm-refresh"?{addEventListener(){}}:card}),addEventListener(){}}});
 const badge=node('[data-hm="age"]');
 assert.equal(badge.hidden,false);
 update({detail:{quote:q}});
 assert.equal(badge.hidden,true);
 assert.match(node('[data-hm="time"]').textContent,/1,337\.57원/);
 Date.now=()=>now+10800000;
 tick();assert.equal(badge.hidden,false);
}finally{Date.now=saved}
console.log("V55.0-32 FX precision, KST rollover, bank vs estimate, 3h boundary and refresh passed");
