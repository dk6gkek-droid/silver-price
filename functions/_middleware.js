import {readImpact,impactHTML} from "./_lib/fx-impact-v5514.js";
import {readRatio,ratioHTML} from "./_lib/gold-silver-ratio-v5513.js";
import {readHomeHistorySnapshot} from "./_lib/home-history-cache-v5510.js";
import {homeHistory,historyScore,metricText,metricDate,chartSvg,rangeSummary} from "../home-history-v5507.js";
// V54.7: validated D1 first/edge fallback; initial HTML is read-only.
import {readSnapshot,readPremium,validCurrent,validPremium} from "./_lib/silver-snapshot-v547.js";
import {validAnalysis} from "./_lib/longterm-quality-v547.js";
const DAY=86400000;
const paths=new Map([["/wall-street-indicators","ratio"],["/wall-street-indicators.html","ratio"],["/silver-calculator","calc"],["/silver-calculator.html","calc"],["/","home"],["/index.html","home"],["/silver-price-1kg","kg"],["/silver-price-1kg.html","kg"],["/silver-price-1don","don"],["/silver-price-1don.html","don"],["/silver-price-100g","hundred"],["/silver-price-100g.html","hundred"],["/silver-risk","risk"],["/silver-risk.html","risk"],["/silver-bar-guide","bar"],["/silver-bar-guide.html","bar"],["/silver-vs-gold","compare"],["/silver-vs-gold.html","compare"],["/fed-silver-gold","fed"],["/fed-silver-gold.html","fed"],["/silver-price-1oz","oz"],["/silver-price-1oz.html","oz"],["/silver-price-500g","fivehundred"],["/silver-price-500g.html","fivehundred"]]);
const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const fxWon=n=>n.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2})+"원";
const costBasis=d=>new Date(Date.parse(d.quoteAt)+9*3600000).toISOString().slice(5,10).replace("-","/")+(d.mode==="actual"?" KB 고시 기준가 대비":" 국제 환산가 대비 · 예상");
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
function silverAnswer(kind,d){
 const g=d.xagUsd*d.usdKrw/31.1034768;
 const price=m=>Math.round(g*m).toLocaleString("ko-KR")+"원";
 const time=new Date(Date.parse(d.updatedAt)+9*3600000).toISOString().slice(0,16).replace("T"," ");
 const unit=kind==="don"?"1돈(3.75g) "+price(3.75):kind==="hundred"?"100g(약 26.67돈) "+price(100):
  kind==="kg"?"1kg(1,000g) "+price(1000):kind==="bar"?"500g "+price(500)+", 1kg "+price(1000):
  "1돈(3.75g) "+price(3.75)+", 100g "+price(100)+", 1kg "+price(1000);
 return time+" 한국시간 기준, 국제 은 시세의 원화 환산가는 "+unit+"입니다. 환율 기준일은 "+d.fxDate+"입니다. 실버바 구매 시 부가세와 판매마진은 별도입니다.";
}
export function build(kind,current,premium,longterm,history){
 const values={},html={},styles={};const set=(id,value)=>{values[id]=String(value)};
 const addNote=[];
 if(validPremium(premium)&&premium.mode==="estimate"&&validCurrent(current)){const basis=current.xagUsd*current.usdKrw/31.1034768*1000;premium={...premium,theoretical1kg:basis,customerBuy:basis*1.309,customerSell:basis*.93,premiumPct:30.9,roundTripGapPct:(1-.93/1.309)*100,quoteAt:current.updatedAt,date:new Date(timestamp(current.updatedAt)+9*3600000).toISOString().slice(0,10),fxDate:current.fxDate}}
 if(validCurrent(current)&&["home","kg","don","hundred","bar","oz","fivehundred","calc"].includes(kind)){
  const g=current.xagUsd*current.usdKrw/31.1034768;
  if(["home","don","hundred","kg","bar"].includes(kind))set("silverAnswer",silverAnswer(kind,current));
  if(kind==="home"){for(const [id,m] of [["priceDonHero",3.75],["price100g",100],["price500g",500],["price1kg",1000]])set(id,won(g*m));set("xagPrice",usd(current.xagUsd));set("usdKrw",fxWon(current.usdKrw));set("updatedAt",stamp(current.updatedAt));set("apiStatus","최근 저장 시세");set("fxDate",current.fxDate||"기준일 미제공");set("calcValue",won(g*3.75));}
  else if(kind==="calc"){
   set("v",won(g*3.75));
   set("s","최근 저장 시세 · "+stamp(current.updatedAt)+" · 환율 기준일 "+(current.fxDate||"미제공"));
  }
  else if(kind==="kg"){set("p",won(g*1000));set("i1",won(g*1000))}
  else if(kind==="don")set("p",won(g*3.75));
  else if(kind==="hundred"){for(const [id,m] of [["p100",100],["p100b",100],["p1don",3.75],["p500",500],["p1000",1000]])set(id,won(g*m))}
  if(["oz","fivehundred"].includes(kind)){set("unitPrice",won(kind==="oz"?current.xagUsd*current.usdKrw:g*500));set("unitUsd",usd(current.xagUsd));set("unitExtra",won(kind==="oz"?g:g*500*1.10));set("unitSource","Gold API · Frankfurter · 최근 저장 시세 "+stamp(current.updatedAt))}
  if(kind==="bar"){for(const m of [100,500,1000]){set("b"+m,won(g*m));set("b"+m+"v",won(g*m*1.10))}set("pbIntl",won(g*1000));set("barSource","최근 저장 시세 · 환율 "+fxWon(current.usdKrw)+" · "+stamp(current.updatedAt))}
  if(["kg","don","hundred"].includes(kind))set("src","최근 저장 시세 · 국제 은 "+usd(current.xagUsd)+"/oz · 환율 "+fxWon(current.usdKrw)+" · "+stamp(current.updatedAt));
  if(values.src)set("src",values.src+" · 환율 기준일 "+(current.fxDate||"미제공"));if(values.unitSource)set("unitSource",values.unitSource+" · 환율 기준일 "+(current.fxDate||"미제공"));if(values.barSource)set("barSource",values.barSource+" · 환율 기준일 "+(current.fxDate||"미제공"));addNote.push("국제 은가격 기준 "+stamp(current.updatedAt)+" (최근 저장값)");
 }
 if(validPremium(premium)&&["home","kg","bar"].includes(kind)){
  const reference=costBasis(premium);
  const actual=premium.mode==="actual",label=actual?"KB 고시 구매가":"KB 거래조건 기준 예상 구매가",sell=actual?"KB 고시 환매가":"KB 거래조건 기준 예상 환매가",basis=(actual?"KB 은행 고시":"은행 고시 미확인 · 거래조건 기준 예상값 (판매마진 19%, 부가세 10%)")+" · "+stamp(premium.quoteAt)+" · 최근 저장값";
  if(kind==="kg"){for(const id of ["k1","heroBuy"])set(id,won(premium.customerBuy));for(const id of ["kSell","heroSell"])set(id,won(premium.customerSell));set("i1",won(premium.theoretical1kg));set("kgBasisLabel",actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg");set("gapBasis",reference);set("gap",pct(premium.premiumPct));set("roundGap",pct(premium.roundTripGapPct));set("kbLabel",label);set("kbSellLabel",sell);set("heroBuyLabel",label);set("heroSellLabel",sell);set("ks",basis);set("heroQuoteSource",basis)}
  else if(kind==="bar"){set("pbKb",won(premium.customerBuy));set("pbKbLabel",label);set("pbPctBasis",reference);set("pbPct",pct(premium.premiumPct));set("pbIntl",won(premium.theoretical1kg));set("pbBasisLabel",actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg");set("pbSource",basis)}
  else {set("premiumKbBuy",won(premium.customerBuy));set("premiumKbLabel",label);set("premiumPctBasis",reference);set("heroPctBasis",reference);set("premiumPct",pct(premium.premiumPct));set("premiumIntl",won(premium.theoretical1kg));set("premiumSource",basis);set("snapshotText",pct(premium.premiumPct));set("premiumHeroMeta",basis);set("checkPremium",reference+" "+pct(premium.premiumPct));set("premiumHeroLabel",actual?"실버바 1kg 고시 구매비용 차이":"실버바 1kg 예상 추가 비용");set("premiumBasisLabel",actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg");set("costBasisLabel",actual?"KB 고시 기준가격":"국제 은 환산가격");set("premiumHeroRule",actual?"은행 고시 기준 · 시장 프리미엄 아님":"판매마진 19% · 부가세 10% · 시장 프리미엄 아님");set("premiumHeroStatus",actual?"은행 고시 · 최근 저장값":"은행 고시 미확인 · 예상값");set("premiumModeBadge",actual?"은행 고시 · 최근 저장값":"은행 고시 미확인 · 거래조건 기준 예상값");set("premiumSellLabel",sell);set("premiumKbSell",won(premium.customerSell));set("premiumHeroMeta","1kg 기준 "+won(Math.abs(premium.customerBuy-premium.theoretical1kg))+(premium.customerBuy>=premium.theoretical1kg?" 추가":" 낮음"));set("costIntl",won(premium.theoretical1kg));set("costVat",won(premium.theoretical1kg*1.10));set("costReal",won(premium.customerBuy));set("costRealLabel",label);set("costExtra","비교 기준가 대비 "+won(Math.abs(premium.customerBuy-premium.theoretical1kg))+(premium.customerBuy>=premium.theoretical1kg?" 추가":" 낮음"))}
  addNote.push(basis);
 }
 if(["home","risk","compare","fed"].includes(kind)&&validAnalysis(longterm)){
  const rows=[];
  for(const y of [5,10,20]){const m=longterm.metrics?.[y],s=m?.silverMdd;if(!s||!finite(s.value)||s.value>0||s.value< -100)continue;if(["home","risk"].includes(kind)){const id=kind==="home"?"mdd"+y:"r"+y;set(id,pct(s.value));set(id+(kind==="home"?"date":"d"),dateOnly(s.peakDate)+" → "+dateOnly(s.troughDate));}rows.push("<tr><td>"+y+"년<br><small>"+m.period.actualFrom+" ~ "+m.period.actualTo+"<br>"+periodEvidence(m.period)+"</small></td><td>"+pct(m.silverReturn)+"</td><td>"+pct(m.goldReturn)+"</td><td>"+pct(s.value)+"</td><td>"+pct(m.goldMdd?.value)+"</td></tr>")}
  if(rows.length===3&&kind==="risk")html.riskTable=rows.join("");
  if(rows.length===3&&kind==="compare")html.vgTable=rows.join("");
  if(kind==="fed"&&Array.isArray(longterm.cycles)){for(const [cycle,id] of [["2004-2006","c1"],["2015-2018","c2"],["2022-2023","c3"]]){const v=longterm.cycles.find(x=>x.id===cycle);if(finite(v?.silver?.change)&&finite(v?.gold?.change))set(id,"은 "+pct(v.silver.change)+" · 금 "+pct(v.gold.change)+" · "+v.period.actualFrom+" ~ "+v.period.actualTo+" · "+periodEvidence(v.period))}}
  if(kind==="home"){
   const cycle=longterm.cycles?.find(c=>c.id==="2022-2023");
   if(finite(cycle?.silver?.change)&&finite(cycle?.gold?.change))set("fedSummary","2022~2023년 금리 인상기 · 은 "+pct(cycle.silver.change)+" · 금 "+pct(cycle.gold.change));
  }
  if(rows.length&&kind==="home"){const m=longterm.metrics?.[20];if(m&&finite(m.silverMdd?.value)){set("checkMdd","20년 MDD "+pct(m.silverMdd.value));set("comparePeriod","공통 관측 기간 "+m.period.actualFrom+" ~ "+m.period.actualTo+" · "+m.period.observations.toLocaleString("ko-KR")+"일");set("silverReturn",pct(m.silverReturn));set("goldReturn",pct(m.goldReturn));set("riskCompare","은 MDD "+pct(m.silverMdd.value)+" · 금 MDD "+pct(m.goldMdd?.value))}}
  if(rows.length||kind==="fed"&&Object.keys(values).length){set("longtermStatus","최근 저장 분석 · 계산 기준 "+stamp(longterm.generatedAt)+" · 공통 관측 마지막 날짜 "+longterm.metrics[20].period.actualTo);addNote.push("장기 분석 계산 기준 "+stamp(longterm.generatedAt))}
 }
 if(kind==="home"&&validCurrent(current)){
  const candidates=(Array.isArray(history)?history:[history]).filter(h=>h&&recent(h.fetchedAt,7*DAY))
   .map(h=>({h,m:homeHistory(h.rows,current)})).filter(x=>x.m).sort((a,b)=>historyScore(b.m)-historyScore(a.m)||timestamp(b.h.fetchedAt)-timestamp(a.h.fetchedAt));
  const m=candidates[0]?.m;
  if(m){for(const [id,n] of [["change1d",1],["change1w",7],["change1m",30],["change1y",365]]){set(id,metricText(m.metrics[n]));set(id+"Date",metricDate(m.metrics[n]))}
   set("homeChangeStatus","최근 저장값 · 가격 기준 "+stamp(current.updatedAt)+" · 이전 일별 평균가격 비교");
   set("historyStatus","최근 저장 일별 자료 · 마지막 관측일 "+m.last);
   const r=m.ranges[365],summary=rangeSummary(r);
   if(r){html.homeHistoryChart=chartSvg(r);set("silverTrendChange","최근 1년 일별 평균 "+summary.change);set("silverTrendRange",summary.detail);
    const pos=r.high>r.low?Math.max(0,Math.min(100,(m.quoteUsd-r.low)/(r.high-r.low)*100)):50;
    set("rangeLow",usd(r.low));set("rangeNow",usd(m.quoteUsd));set("rangeHigh",usd(r.high));set("rangePositionText","1년 범위의 "+Math.round(pos)+"% 지점");styles.rangeFill="width:"+pos+"%";styles.rangeDot="left:"+pos+"%;visibility:visible";set("checkPosition","최근 1년 "+Math.round(pos)+"% 지점");set("rangeInterpret","최근 저장된 일별 평균가격 범위와 현재 저장 시세의 비교입니다.");
   }
  }
 }
 return {values,html,styles,addNote,rawPremium:values.premiumModeBadge?premium:null};
}
async function legacyRequest(context){
 const request=context.request,url=new URL(request.url);
 const response=await context.next();
 if(request.method!=="GET")return response;
 if(/^\/api\/(current|premium|longterm)$/.test(url.pathname)){const h=new Headers(response.headers);h.set("X-Robots-Tag","noindex, nofollow");return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h})}
 const kind=paths.get(url.pathname);
 if(!kind||!response.ok||!response.headers.get("content-type")?.includes("text/html"))return response;
 try{
  // Overlap independent snapshot reads. Never fetch upstream from HTML.
  let impact;
  if(kind==="ratio"){impact=readImpact(context).catch(()=>null)}
  const [current,premium,longterm,history]=await Promise.all([["home","kg","don","hundred","bar","oz","fivehundred","calc"].includes(kind)?readSnapshot(context,"current"):null,["home","kg","bar"].includes(kind)?readPremium(context):null,["home","risk","compare","fed","ratio"].includes(kind)?readSnapshot(context,"longterm"):null,kind==="home"?Promise.all([readHomeHistorySnapshot(context),read("raw-XAG-8500-v36"),read("raw-XAG-v547")]).then(([shared,legacy,newer])=>[shared,legacy?.symbol==="XAG"?legacy:null,newer&&(!Object.hasOwn(newer,"symbol")||newer.symbol==="XAG")?newer:null]):null]);
  const data=build(kind,current,premium,longterm,history);
  if(kind==="home"||kind==="ratio"){try{const rendered=ratioHTML(await readRatio(context,longterm),kind==="ratio");if(rendered)data.html.ratioLive=rendered}catch{}}
  if(kind==="ratio"){try{const rendered=impactHTML(await impact);if(rendered)data.html.fxImpactLive=rendered}catch{}}
  if(!Object.keys(data.values).length&&!Object.keys(data.html).length)return response;
  const rewriter=new HTMLRewriter();
  if(kind==="calc"&&data.values.v){
   const rate=current.xagUsd*current.usdKrw/31.1034768;
   rewriter.on("#v",{element(e){e.setAttribute("data-rate",String(rate))}});
  }
  if(kind==="home"&&data.values.premiumModeBadge){for(const [id,key] of [["premiumIntl","theoretical1kg"],["premiumKbBuy","customerBuy"]]){
   rewriter.on("#"+id,{element(e){e.setAttribute("data-price",String(data.rawPremium[key]))}});
  }
  rewriter.on("#premiumModeBadge, #premiumHeroStatus",{element(e){e.setAttribute("data-mode",premium.mode)}});}
  for(const [id,value] of Object.entries(data.values))rewriter.on("#"+id,{element(e){e.setInnerContent(value)}});
  for(const [id,value] of Object.entries(data.styles))rewriter.on("#"+id,{element(e){e.setAttribute("style",value)}});
  for(const [id,value] of Object.entries(data.html))rewriter.on("#"+id,{element(e){e.setInnerContent(value,{html:true})}});
  rewriter.on("main",{element(e){if(validCurrent(current))e.setAttribute("data-silver-quote-v547",JSON.stringify(current));e.prepend("<span class=\"v48-snapshot-note\" hidden aria-hidden=\"true\"></span>",{html:true})}});
  const headers=new Headers(response.headers);headers.set("Cache-Control","no-cache");headers.delete("ETag");headers.delete("Content-Length");
  return rewriter.transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers}));
 }catch{return response}
}

import {releaseRequest} from "./_lib/release-v531.js";
import {responsePolicy} from "./_lib/response-policy-v5509.js";
export async function onRequest(context){return responsePolicy(context.request,await releaseRequest(context,legacyRequest))}
