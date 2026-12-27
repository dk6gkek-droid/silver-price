// V54.7: validated D1 first/edge fallback; initial HTML is read-only.
import {readSnapshot,readPremium,validCurrent,validPremium} from "./_lib/silver-snapshot-v547.js";
import {validAnalysis} from "./_lib/longterm-quality-v547.js";
const DAY=86400000;
const paths=new Map([["/silver-calculator","calc"],["/silver-calculator.html","calc"],["/","home"],["/index.html","home"],["/silver-price-1kg","kg"],["/silver-price-1kg.html","kg"],["/silver-price-1don","don"],["/silver-price-1don.html","don"],["/silver-price-100g","hundred"],["/silver-price-100g.html","hundred"],["/silver-risk","risk"],["/silver-risk.html","risk"],["/silver-bar-guide","bar"],["/silver-bar-guide.html","bar"],["/silver-vs-gold","compare"],["/silver-vs-gold.html","compare"],["/fed-silver-gold","fed"],["/fed-silver-gold.html","fed"],["/silver-price-1oz","oz"],["/silver-price-1oz.html","oz"],["/silver-price-500g","fivehundred"],["/silver-price-500g.html","fivehundred"]]);
const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const won=n=>Math.round(n).toLocaleString("ko-KR")+"원";
const usd=n=>"$"+n.toFixed(2);
const pct=n=>finite(n)?(n>0?"+":"")+n.toFixed(2)+"%":"자료 없음";
const periodEvidence=p=>p.observations.toLocaleString("ko-KR")+"개 공통 관측일 ("+(100*p.observations/((Date.parse(p.requestedTo)-Date.parse(p.requestedFrom))/DAY+1)).toFixed(1)+"%) · 최대 공백 "+p.maxGapDays+"일";
function timestamp(v){if(v==null||v==="")return NaN;const n=typeof v==="number"||/^\d+$/.test(String(v))?Number(v):Date.parse(v);return n<1e12?n*1000:n}
function recent(v,max){const t=timestamp(v),age=Date.now()-t;return Number.isFinite(t)&&age>=-600000&&age<=max}
function stamp(v){return new Date(timestamp(v)).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false})+" (한국시간)"}
function dateOnly(v){return /^\d{4}-\d{2}-\d{2}/.test(String(v))?String(v).slice(0,10):"날짜 확인 필요"}
function key(path){return new Request("https://silver-today.com/__edgecache/"+path)}
async function read(path){try{return await (await caches.default.match(key(path)))?.json()||null}catch{return null}}
export function build(kind,current,premium,longterm,history){
 const values={},html={},styles={};const set=(id,value)=>{values[id]=String(value)};
 const addNote=[];
 if(validPremium(premium)&&premium.mode==="estimate"&&validCurrent(current)){const basis=current.xagUsd*current.usdKrw/31.1034768*1000;premium={...premium,theoretical1kg:basis,customerBuy:basis*1.309,customerSell:basis*.93,premiumPct:30.9,roundTripGapPct:(1-.93/1.309)*100,quoteAt:current.updatedAt,date:new Date(timestamp(current.updatedAt)+9*3600000).toISOString().slice(0,10),fxDate:current.fxDate}}
 if(validCurrent(current)&&["home","kg","don","hundred","bar","oz","fivehundred","calc"].includes(kind)){
  const g=current.xagUsd*current.usdKrw/31.1034768;
  if(kind==="home"){for(const [id,m] of [["priceDonHero",3.75],["price100g",100],["price500g",500],["price1kg",1000]])set(id,won(g*m));set("xagPrice",usd(current.xagUsd));set("usdKrw",won(current.usdKrw));set("updatedAt",stamp(current.updatedAt));set("apiStatus","최근 저장 시세");set("fxDate",current.fxDate||"기준일 미제공");set("calcValue",won(g*3.75));}
  else if(kind==="calc"){
   set("v",won(g*3.75));
   set("s","최근 저장 시세 · "+stamp(current.updatedAt)+" · 환율 기준일 "+(current.fxDate||"미제공"));
  }
  else if(kind==="kg"){set("p",won(g*1000));set("i1",won(g*1000))}
  else if(kind==="don")set("p",won(g*3.75));
  else if(kind==="hundred"){for(const [id,m] of [["p100",100],["p100b",100],["p1don",3.75],["p500",500],["p1000",1000]])set(id,won(g*m))}
  if(["oz","fivehundred"].includes(kind)){set("unitPrice",won(kind==="oz"?current.xagUsd*current.usdKrw:g*500));set("unitUsd",usd(current.xagUsd));set("unitExtra",won(kind==="oz"?g:g*500*1.10));set("unitSource","Gold API · Frankfurter · 최근 저장 시세 "+stamp(current.updatedAt))}
  if(kind==="bar"){for(const m of [100,500,1000]){set("b"+m,won(g*m));set("b"+m+"v",won(g*m*1.10))}set("pbIntl",won(g*1000));set("barSource","최근 저장 시세 · "+stamp(current.updatedAt))}
  if(["kg","don","hundred"].includes(kind))set("src","최근 저장 시세 · 국제 은 "+usd(current.xagUsd)+"/oz · 환율 "+won(current.usdKrw)+" · "+stamp(current.updatedAt));
  if(values.src)set("src",values.src+" · 환율 기준일 "+(current.fxDate||"미제공"));if(values.unitSource)set("unitSource",values.unitSource+" · 환율 기준일 "+(current.fxDate||"미제공"));if(values.barSource)set("barSource",values.barSource+" · 환율 기준일 "+(current.fxDate||"미제공"));addNote.push("국제 은가격 기준 "+stamp(current.updatedAt)+" (최근 저장값)");
 }
 if(validPremium(premium)&&["home","kg","bar"].includes(kind)){
  const actual=premium.mode==="actual",label=actual?"KB 고시 구매가":"KB 거래조건 기준 예상 구매가",sell=actual?"KB 고시 환매가":"KB 거래조건 기준 예상 환매가",basis=(actual?"KB 은행 고시":"은행 고시 미확인 · 거래조건 기준 예상값 (판매마진 19%, 부가세 10%)")+" · "+stamp(premium.quoteAt)+" · 최근 저장값";
  if(kind==="kg"){for(const id of ["k1","heroBuy"])set(id,won(premium.customerBuy));for(const id of ["kSell","heroSell"])set(id,won(premium.customerSell));set("i1",won(premium.theoretical1kg));set("kgBasisLabel",actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg");set("gap",pct(premium.premiumPct));set("roundGap",pct(premium.roundTripGapPct));set("kbLabel",label);set("kbSellLabel",sell);set("heroBuyLabel",label);set("heroSellLabel",sell);set("ks",basis);set("heroQuoteSource",basis)}
  else if(kind==="bar"){set("pbKb",won(premium.customerBuy));set("pbKbLabel",label);set("pbPct",pct(premium.premiumPct));set("pbIntl",won(premium.theoretical1kg));set("pbBasisLabel",actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg");set("pbSource",basis)}
  else {set("premiumKbBuy",won(premium.customerBuy));set("premiumKbLabel",label);set("premiumPct",pct(premium.premiumPct));set("premiumIntl",won(premium.theoretical1kg));set("premiumSource",basis);set("snapshotText",pct(premium.premiumPct));set("premiumHeroMeta",basis);set("checkPremium",(actual?"고시 비용차 ":"예상 비용차 ")+pct(premium.premiumPct));set("premiumHeroLabel",actual?"실버바 고시 구매비용 차이":"실버바 예상 추가 비용");set("premiumBasisLabel",actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg");set("costBasisLabel",actual?"KB 고시 기준가격":"국제 은 환산가격");set("premiumHeroRule",actual?"은행 고시 기준 · 시장 프리미엄 아님":"판매마진 19% · 부가세 10% · 시장 프리미엄 아님");set("premiumHeroStatus","최근 저장값");set("premiumHeroMeta",won(Math.abs(premium.customerBuy-premium.theoretical1kg))+(premium.customerBuy>=premium.theoretical1kg?" 추가":" 낮음"));set("costIntl",won(premium.theoretical1kg));set("costVat",won(premium.theoretical1kg*1.10));set("costReal",won(premium.customerBuy));set("costRealLabel",label);set("costExtra","비교 기준가 대비 "+won(Math.abs(premium.customerBuy-premium.theoretical1kg))+(premium.customerBuy>=premium.theoretical1kg?" 추가":" 낮음"))}
  addNote.push(basis);
 }
 if(["home","risk","compare","fed"].includes(kind)&&validAnalysis(longterm)){
  const rows=[];
  for(const y of [5,10,20]){const m=longterm.metrics?.[y],s=m?.silverMdd;if(!s||!finite(s.value)||s.value>0||s.value< -100)continue;if(["home","risk"].includes(kind)){const id=kind==="home"?"mdd"+y:"r"+y;set(id,pct(s.value));set(id+(kind==="home"?"date":"d"),dateOnly(s.peakDate)+" → "+dateOnly(s.troughDate));}rows.push("<tr><td>"+y+"년<br><small>"+m.period.actualFrom+" ~ "+m.period.actualTo+"<br>"+periodEvidence(m.period)+"</small></td><td>"+pct(m.silverReturn)+"</td><td>"+pct(m.goldReturn)+"</td><td>"+pct(s.value)+"</td><td>"+pct(m.goldMdd?.value)+"</td></tr>")}
  if(rows.length===3&&kind==="risk")html.riskTable=rows.join("");
  if(rows.length===3&&kind==="compare")html.vgTable=rows.join("");
  if(kind==="fed"&&Array.isArray(longterm.cycles)){for(const [cycle,id] of [["2004-2006","c1"],["2015-2018","c2"],["2022-2023","c3"]]){const v=longterm.cycles.find(x=>x.id===cycle);if(finite(v?.silver?.change)&&finite(v?.gold?.change))set(id,"은 "+pct(v.silver.change)+" · 금 "+pct(v.gold.change)+" · "+v.period.actualFrom+" ~ "+v.period.actualTo+" · "+periodEvidence(v.period))}}
  if(rows.length&&kind==="home"){const m=longterm.metrics?.[20];if(m&&finite(m.silverMdd?.value)){set("checkMdd","20년 MDD "+pct(m.silverMdd.value));set("comparePeriod","공통 관측 기간 "+m.period.actualFrom+" ~ "+m.period.actualTo+" · "+m.period.observations.toLocaleString("ko-KR")+"일");set("silverReturn",pct(m.silverReturn));set("goldReturn",pct(m.goldReturn));set("riskCompare","은 MDD "+pct(m.silverMdd.value)+" · 금 MDD "+pct(m.goldMdd?.value))}}
  if(rows.length||kind==="fed"&&Object.keys(values).length){set("longtermStatus","최근 저장 분석 · 계산 기준 "+stamp(longterm.generatedAt)+" · 공통 관측 마지막 날짜 "+longterm.metrics[20].period.actualTo);addNote.push("장기 분석 계산 기준 "+stamp(longterm.generatedAt))}
 }
 if(kind==="home"&&validCurrent(current)&&history&&recent(history.fetchedAt,7*DAY)&&Array.isArray(history.rows)){
  const ref=timestamp(current.updatedAt),rs=history.rows.filter(r=>positive(r.__price)&&Number.isFinite(timestamp(r.__date))&&timestamp(r.__date)>=ref-365*DAY&&timestamp(r.__date)<=ref+DAY);
  if(rs.length>=250){const nums=rs.map(r=>r.__price),low=Math.min(...nums),high=Math.max(...nums),now=current.xagUsd;if(high>low){const pos=Math.max(0,Math.min(100,(now-low)/(high-low)*100));set("rangeLow",usd(low));set("rangeNow",usd(now));set("rangeHigh",usd(high));set("rangePositionText","1년 범위의 "+Math.round(pos)+"% 지점");styles.rangeFill="width:"+pos+"%";styles.rangeDot="left:"+pos+"%";set("checkPosition","최근 1년 "+Math.round(pos)+"% 지점");set("rangeInterpret","최근 저장된 일별 은가격 범위와 현재 저장 시세의 비교입니다.");set("silverTrendRange","저가 "+usd(low)+" · 현재 "+usd(now)+" · 고가 "+usd(high));set("historyStatus","최근 저장 일별 자료 · 마지막 관측일 "+dateOnly(rs.map(r=>r.__date).sort().at(-1)));addNote.push("1년 범위: 최근 저장된 일별 가격 기준")}}
 }
 return {values,html,styles,addNote};
}
async function legacyRequest(context){
 const request=context.request,url=new URL(request.url);
 const response=await context.next();
 if(request.method!=="GET")return response;
 if(/^\/api\/(current|premium|longterm)$/.test(url.pathname)){const h=new Headers(response.headers);h.set("X-Robots-Tag","noindex, nofollow");return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h})}
 const kind=paths.get(url.pathname);
 if(!kind||!response.ok||!response.headers.get("content-type")?.includes("text/html"))return response;
 try{
  const [current,premium,longterm,history]=await Promise.all([["home","kg","don","hundred","bar","oz","fivehundred","calc"].includes(kind)?readSnapshot(context,"current"):null,["home","kg","bar"].includes(kind)?readPremium(context):null,["home","risk","compare","fed"].includes(kind)?readSnapshot(context,"longterm"):null,kind==="home"?read("raw-XAG-8500-v36"):null]);
  const data=build(kind,current,premium,longterm,history);
  if(!Object.keys(data.values).length&&!Object.keys(data.html).length)return response;
  const rewriter=new HTMLRewriter();
  if(kind==="calc"&&data.values.v){
   const rate=current.xagUsd*current.usdKrw/31.1034768;
   rewriter.on("#v",{element(e){e.setAttribute("data-rate",String(rate))}});
  }
  for(const [id,value] of Object.entries(data.values))rewriter.on("#"+id,{element(e){e.setInnerContent(value)}});
  for(const [id,value] of Object.entries(data.styles))rewriter.on("#"+id,{element(e){e.setAttribute("style",value)}});
  for(const [id,value] of Object.entries(data.html))rewriter.on("#"+id,{element(e){e.setInnerContent(value,{html:true})}});
  rewriter.on("main",{element(e){if(validCurrent(current))e.setAttribute("data-silver-quote-v547",JSON.stringify(current));e.prepend("<span class=\"v48-snapshot-note\" hidden aria-hidden=\"true\"></span>",{html:true})}});
  const headers=new Headers(response.headers);headers.set("Cache-Control","no-cache");headers.delete("ETag");headers.delete("Content-Length");
  return rewriter.transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
 }catch{return response}
}

import {releaseRequest} from "./_lib/release-v531.js";
export async function onRequest(context){return releaseRequest(context,legacyRequest)}
