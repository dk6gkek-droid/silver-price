import {readPremium,saveSnapshot,validPremium} from "../_lib/silver-snapshot-v547.js";
import { onRequestGet as currentQuote } from "./current.js";
const DAY=86400, HOUR=3600;
const KB_URL="https://obank.kbstar.com/quics?page=C039209";
const KB_GUIDE="https://obank.kbstar.com/quics?page=C039198";
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
function plain(html){return html.replace(/<script\b[\s\S]*?<\/script>/gi," ").replace(/<style\b[\s\S]*?<\/style>/gi," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()}
function parseKb(html,now=Date.now()){
  // Only accept a 1kg quote table with the expected bank column labels.
  for(const m of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)){
    const t=plain(m[0]);
    if(!/적용시간/.test(t)||!/기준가격/.test(t)||!/1\s*kg/i.test(t)||!/고객이\s*사실\s*때/.test(t)||!/고객이\s*파실\s*때/.test(t)||!/은가격/.test(t)||!/원달러환율/.test(t))continue;
    const prefix=plain(html.slice(Math.max(0,m.index-1800),m.index));
    const dates=[...(prefix+" "+t).matchAll(/고시기준일\s*[:：]?\s*(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})/g)];
    if(!dates.length)continue;
    const d=dates.at(-1),date=d[1]+"-"+d[2].padStart(2,"0")+"-"+d[3].padStart(2,"0");
    if(new Date(date+"T00:00:00Z").toString()==="Invalid Date"||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)continue;
    const rows=[];
    for(const r of m[0].matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
      const a=[...r[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(v=>plain(v[1]));
      if(a.length!==6||!/^\d{2}:\d{2}:\d{2}$/.test(a[0])||!a.slice(1).every(v=>/^\d[\d,]*(?:\.\d+)?$/.test(v)))continue;
      const [basis,buy,sell,silverUsd,usdKrw]=a.slice(1).map(v=>Number(v.replace(/,/g,"")));
      if(![basis,buy,sell,silverUsd,usdKrw].every(pos))continue;
      const theoretical1kg=basis*1000,implied=silverUsd*usdKrw/31.1034768;
      // Broad sanity bounds, not an assumption that future bank margins stay fixed.
      if(Math.abs(basis/implied-1)>0.05||buy/theoretical1kg<1||buy/theoretical1kg>2||sell/theoretical1kg<0.5||sell/theoretical1kg>1.05||sell>=buy)continue;
      const quoteAt=date+"T"+a[0]+"+09:00",ts=Date.parse(quoteAt);
      if(!Number.isFinite(ts)||ts>now+600000||now-ts>4*DAY*1000)continue;
      rows.push({ts,data:makeData("actual",theoretical1kg,buy,sell,silverUsd,usdKrw,{date,time:a[0],quoteAt,fxDate:null})});
    }
    if(rows.length)return rows.sort((a,b)=>b.ts-a.ts)[0].data;
  }
  return null;
}
function makeData(mode,basis,buy,sell,silverUsd,usdKrw,meta){
 return {mode,...meta,basisPerGram:basis/1000,theoretical1kg:basis,vatOnly1kg:basis*1.1,customerBuy:buy,customerSell:sell,silverUsd,usdKrw,premiumPct:(buy/basis-1)*100,overVatPct:(buy/(basis*1.1)-1)*100,roundTripGapPct:(1-sell/buy)*100,source:mode==="actual"?"KB국민은행 실버바 고시가격":"KB국민은행 거래조건 기준 예상값",sourceUrl:KB_URL,guideUrl:KB_GUIDE,basisType:mode==="actual"?"kb_quote":"international_reference"};
}
async function calculatedFallback(context){
 const r=await currentQuote(context);if(!r.ok)throw Error("reference price unavailable");const d=await r.json();
 const ts=Date.parse(d.updatedAt||"");
 if(!pos(d.xagUsd)||!pos(d.usdKrw)||!Number.isFinite(ts)||Date.now()-ts>4*DAY*1000||ts>Date.now()+600000)throw Error("reference price missing or outdated");
 const date=new Date(ts+9*3600000).toISOString().slice(0,10);
 if(new Date(Date.now()+9*3600000).toISOString().slice(0,10)>"2027-06-20")throw Error("bank terms require review");
 const basis=d.xagUsd*d.usdKrw/31.1034768*1000;
 return makeData("estimate",basis,basis*1.19*1.1,basis*.93,d.xagUsd,d.usdKrw,{date,time:null,quoteAt:d.updatedAt,fxDate:d.fxDate||null,salesMarginPct:19,purchaseVatPct:10,repurchaseMarginPct:7,termsValidThrough:"2027-06-20"});
}
export async function onRequestGet(context){
 const saved=await readPremium(context,Date.now(),true);
 if(saved&&Date.now()-Date.parse(saved.fetchedAt)<(saved.mode==="actual"?DAY:HOUR)*1000)return Response.json({...saved,snapshotStatus:"cached"},{headers:{"Cache-Control":"public,max-age="+Math.max(1,Math.min(HOUR,(saved.mode==="actual"?DAY:HOUR)-Math.ceil((Date.now()-Date.parse(saved.fetchedAt))/1000)))}});
 try{
  let data=null;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{const r=await fetch(KB_URL,{headers:{"Accept":"text/html,application/xhtml+xml","User-Agent":"Mozilla/5.0 (compatible; SilverToday/1.0; +https://silver-today.com/)"},signal:controller.signal,cf:{cacheTtl:DAY,cacheEverything:true}});if(r.ok)data=parseKb(await r.text())}catch{}finally{clearTimeout(timer)}
  if(!data&&saved?.mode==="actual"&&validPremium(saved))return Response.json({...saved,snapshotStatus:"saved"},{headers:{"Cache-Control":"no-store"}});
  if(!data)data=await calculatedFallback(context);
  const ttl=data.mode==="actual"?DAY:HOUR;
  const snapshot={...data,fetchedAt:new Date().toISOString(),cachePolicy:data.mode==="actual"?"24 hours":"1 hour"};
  if(!validPremium(snapshot))throw Error("invalid premium");
  if(saved?.mode===snapshot.mode&&Date.parse(snapshot.quoteAt)<Date.parse(saved.quoteAt))return Response.json({...saved,snapshotStatus:"saved"},{headers:{"Cache-Control":"no-store"}});
  await saveSnapshot(context,"premium-"+snapshot.mode,snapshot);
  return Response.json({...snapshot,snapshotStatus:"fresh"},{headers:{"Cache-Control":"public, max-age="+ttl+", s-maxage="+ttl}});
 }catch{if(validPremium(saved))return Response.json({...saved,snapshotStatus:"saved"},{headers:{"Cache-Control":"no-store"}});return Response.json({error:"premium_endpoint_failed"},{status:502,headers:{"Cache-Control":"no-store"}})}
}