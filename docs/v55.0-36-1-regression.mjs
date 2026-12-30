import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import * as lib from "../home-history-v5507.js";
const file=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const nodes={},listeners={},cardNodes={},window={
 addEventListener:(k,f)=>listeners[k]=f,
 dispatchEvent:e=>listeners[e.type]?.(e)
};
const get=id=>nodes[id]??={value:0,style:{},dataset:{},classList:{toggle(){},remove(){}},addEventListener(k,f){this["on"+k]=f}};
const card={getAttribute:()=>null,querySelector:id=>cardNodes[id]??={}};
const root={querySelector:id=>id.startsWith("#")?get(id):card};
const document={getElementById:id=>id==="home-metal-overview"?root:get(id),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
const iso=t=>new Date(t).toISOString(),now=Date.now(),day=86400000;
const q={xagUsd:41,usdKrw:1333.25,updatedAt:iso(now),fetchedAt:iso(now),fxDate:iso(now-day).slice(0,10)};
let response=q;
const ctx={window,document,lib,location:{hash:""},setInterval(){},setTimeout,clearTimeout,AbortController,
 CustomEvent:class{constructor(type,{detail}){Object.assign(this,{type,detail})}},Event,
 fetch:async url=>url.startsWith("/api/current")?Response.json(response):new Response(null,{status:503})};
runInNewContext(file("home-metals-v536.js"),ctx);
runInNewContext(file("price-display-v494.js"),ctx);
ctx.STQuote=window.STQuote;
get("amount").value=2;get("unit").value=3.75;
runInNewContext(file("app-v31.js").replace(/load\(\);\s*$/,""),ctx);
ctx.rows=Array.from({length:370},(_,i)=>({day:iso(now-(370-i)*day).slice(0,10),avg_price:40}));
runInNewContext("state.historyRaw=rows;state.historyModule=lib",ctx);
const refresh=window.STHomeSilver.refresh;
const old={...q,xagUsd:40.4095,updatedAt:iso(now-60000),fetchedAt:iso(now-60000)};
assert.ok(refresh(old));
const pair=()=>[get("priceDonHero").textContent,cardNodes['[data-hm="don"]'].textContent];
assert.deepEqual(pair(),["6,496원","6,496원"]);
await get("#hm-refresh").onclick();
assert.deepEqual(pair(),["6,590원","6,590원"]);
assert.equal(get("calcValue").textContent,"13,181원");
assert.match(get("silverAnswer").textContent,/6,590원/);
assert.equal(get("change1d").textContent,"+2.50%");
for(response of [old,{...q,usdKrw:0},{...q,xagUsd:42,fetchedAt:old.fetchedAt},{...q,fxDate:iso(now-2*day).slice(0,10)}]){
 await get("#hm-refresh").onclick();
 assert.deepEqual(pair(),["6,590원","6,590원"]);
 assert.equal(get("calcValue").textContent,"13,181원");
}
console.log("36-1: manual refresh, delayed response, FX validation, summary, history and quantity passed");
