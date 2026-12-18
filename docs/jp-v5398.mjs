import assert from "node:assert/strict";
import {getJpySpotFx,chooseJpyFx,jpyQuote,jpyHistory} from "../functions/_lib/jp-metals-v539.js";
import {windowDates,DAY,OZ} from "../functions/_lib/multi-asset-v526.js";
const now=Date.now(),iso=t=>new Date(t).toISOString(),day=t=>iso(t).slice(0,10);
const legacy={currency:"JPY",status:"reference",xagUsd:OZ,jpyPerGram:151,usdJpy:151,fxDate:day(now),fetchedAt:iso(now)};
const d1={raw:{base:"USD",quote:"JPY",rate:150,date:day(now)},fetchedAt:iso(now-60000)};
const db={prepare:()=>({bind:()=>({first:async()=>({due:now+3600000,payload:JSON.stringify(d1)})})})};
globalThis.caches={default:{match:async()=>Response.json(legacy)}};
globalThis.fetch=()=>{throw Error("unexpected upstream")};
const fx=await getJpySpotFx({env:{COPPER_DB:db}});
assert.equal(fx.raw.rate,151);
assert.equal(fx.raw.rate,chooseJpyFx(d1,legacy,now).raw.rate);
assert.equal(chooseJpyFx(d1,{...legacy,jpyPerGram:123},now),d1);
assert.equal(chooseJpyFx(null,{...legacy,fxFetchedAt:iso(now-3*DAY)},now),null);
for(const symbol of ["XAU","XPT","XPD"]){
 const spot={raw:{symbol,price:OZ,updatedAt:iso(now)},fetchedAt:iso(now)};
 assert.equal(jpyQuote(symbol,spot,fx,now).jpy.perGram,151);
 assert.equal(jpyQuote(symbol,spot,null,now).jpy,null);
 for(const days of [30,90,365,1826,3652,7305]){
  const {from,to}=windowDates(days,now);
  const dates=Array.from({length:days},(_,i)=>day(Date.parse(from)+i*DAY));
  const prices={symbol,fetchedAt:iso(now),rows:dates.map((date,i)=>({date,avg_price:OZ*(1+i/(days-1))}))};
  const rates={fetchedAt:iso(now),rows:dates.map(date=>({...d1.raw,date}))};
  for(const currency of ["JPY","USD"]){
   const data=jpyHistory(symbol,prices,rates,currency,days,now);
   assert.equal(data.period.actualFrom,from);
   assert.equal(data.period.actualTo,to);
   assert.equal(data.stats.returnPct,100);
   assert.equal(data.points[0].price,currency==="JPY"?150:OZ);
   assert.ok(data.points.length<=400);
  }
  const partial=jpyHistory(symbol,prices,{...rates,rows:rates.rows.slice(16)},"JPY",days,now);
  assert.equal(partial.stats,null);
 }
}
console.log("JPY cache parity, fallback, expiry and 3 x 6 x 2 history cases passed");
