/* V49.6 unit tools: local calculations; no extra API calls. */
(function(root){
"use strict";
const OZ=31.1034768,MAX=1e12;
const number=(x,min=0,max=MAX)=>{if(x==null||String(x).trim()==="")throw Error("입력값을 확인하세요.");const n=Number(x);if(!Number.isFinite(n)||n<min||n>max)throw Error("입력 범위를 확인하세요.");return n};
const money=n=>Math.round(n).toLocaleString("ko-KR")+"원";
const signed=n=>(n>0?"+":"")+money(n);
const pct=n=>(n>0?"+":"")+n.toFixed(2)+"%";
const gram=n=>n.toLocaleString("ko-KR",{maximumFractionDigits:4})+"g";
function purity(w,u,p,g){const weight=number(w,.0001,100000)*number(u,1,3.75),ratio=number(p,.0001,1000)/1000,price=number(g,.01,1e7);return {weight,silver:weight*ratio,value:weight*ratio*price,full:weight*price}}
function accumulation(months,ref,sell){const paid=months.filter(v=>String(v).trim()!=="").map(v=>number(v,1));if(!paid.length)throw Error("구매금액을 한 달 이상 입력하세요.");const total=paid.reduce((a,b)=>a+b,0),spot=number(ref,.01),count=paid.length,metal=spot*count;const resale=String(sell??"").trim()===""?null:number(sell,0)*count;return {count,weight:count*100,total,average:total/count,metal,metalGap:metal-total,resale,profit:resale===null?null:resale-total,rate:resale===null?null:(resale/total-1)*100}}
function scenario(buy,sell,fee,change){const b=number(buy,1),s=number(sell,1),f=number(fee),r=number(change,-100,500),future=s*(1+r/100),net=future-f,profit=net-b;return {future,net,profit,rate:profit/b*100,needed:Math.max(0,((b+f)/s-1)*100)}}
function currency(x,fx,y,fy){const base=number(x,.01,1e6)*number(fx,.01,1e7),next=number(y,.01,1e6)*number(fy,.01,1e7);return {base,next,diff:next-base,rate:(next/base-1)*100}}
function compare(b1,s1,b2,s2){const a=number(b1,1),b=number(b2,1),x=number(s1,0),y=number(s2,0);return {gapA:x-a,gapB:y-b,rateA:(x/a-1)*100,rateB:(y/b-1)*100,buyDiff:b-a,sellDiff:y-x}}
const api={purity,accumulation,scenario,currency,compare};root.STUnitMath=api;
if(typeof document==="undefined")return;
let quote=null;
const $=id=>document.getElementById(id);
const val=id=>$(id).value;
const put=(id,v)=>{$(id).textContent=v};
const config={
 purity:{fields:["utWeight","utUnit","utPurity","utGramPrice"],outputs:["utPure","utValue","utFull"],run(){const a=purity(val("utWeight"),val("utUnit"),val("utPurity"),val("utGramPrice"));put("utPure",gram(a.silver));put("utValue",money(a.value));put("utFull",money(a.full))},use(q){$("utGramPrice").value=(q.xagUsd*q.usdKrw/OZ).toFixed(4)}},
 accumulation:{fields:[...Array.from({length:12},(_,i)=>"utMonth"+(i+1)),"utRef100","utResale100"],outputs:["utWeightOut","utTotal","utAvg","utMetal","utMetalGap","utResale","utProfit","utRate"],run(){const a=accumulation(Array.from({length:12},(_,i)=>val("utMonth"+(i+1))),val("utRef100"),val("utResale100"));put("utWeightOut",gram(a.weight));put("utTotal",money(a.total));put("utAvg",money(a.average));put("utMetal",money(a.metal));put("utMetalGap",signed(a.metalGap));put("utResale",a.resale===null?"견적 미입력":money(a.resale));put("utProfit",a.profit===null?"견적 미입력":signed(a.profit));put("utRate",a.rate===null?"견적 미입력":pct(a.rate))},use(q){$("utRef100").value=(q.xagUsd*q.usdKrw/OZ*100).toFixed(2)}},
 scenario:{fields:["utBuy","utSell","utFee","utChange"],outputs:["utFuture","utNet","utProfit","utRate","utNeeded"],run(){const a=scenario(val("utBuy"),val("utSell"),val("utFee"),val("utChange"));put("utFuture",money(a.future));put("utNet",money(a.net));put("utProfit",signed(a.profit));put("utRate",pct(a.rate));put("utNeeded",a.needed.toFixed(2)+"%")}},
 currency:{fields:["utXag","utFx","utNextXag","utNextFx"],outputs:["utBase","utNext","utDiff","utRate"],run(){const a=currency(val("utXag"),val("utFx"),val("utNextXag"),val("utNextFx"));put("utBase",money(a.base));put("utNext",money(a.next));put("utDiff",signed(a.diff));put("utRate",pct(a.rate))},use(q){$("utXag").value=String(q.xagUsd);$("utFx").value=String(q.usdKrw);$("utNextXag").value=String(q.xagUsd);$("utNextFx").value=String(q.usdKrw)}},
 compare:{fields:["utBuyA","utSellA","utBuyB","utSellB"],outputs:["utGapA","utRateA","utGapB","utRateB","utBuyDiff","utSellDiff"],run(){const a=compare(val("utBuyA"),val("utSellA"),val("utBuyB"),val("utSellB"));put("utGapA",signed(a.gapA));put("utRateA",pct(a.rateA));put("utGapB",signed(a.gapB));put("utRateB",pct(a.rateB));put("utBuyDiff",signed(a.buyDiff));put("utSellDiff",signed(a.sellDiff))}}
};
function start(){const form=$("utForm");if(!form)return;const cfg=config[form.dataset.tool];if(!cfg)return;const status=$("utStatus"),source=$("utInputSource"),button=$("utUseCurrent");function run(){try{cfg.run();status.textContent="입력값 기준 계산 결과입니다."}catch(e){for(const id of cfg.outputs)put(id,"—");status.textContent=e.message||"입력값을 확인하세요."}}form.addEventListener("submit",e=>{e.preventDefault();run()});form.addEventListener("input",e=>{if(e.target.matches("input,select")){source.textContent="사용자 입력값 · 실제 거래가격과 다를 수 있습니다.";run()}});if(button&&cfg.use){button.disabled=true;button.textContent="국제 시세 기준값 적용 (연결 확인 필요)";button.addEventListener("click",()=>{if(!root.STQuote?.current(quote))return;cfg.use(quote);source.textContent="기준값: 국제 은 시세 "+root.STQuote.stamp(quote.updatedAt)+" · 환율 기준일 "+(quote.fxDate||"미제공")+" · 실물 거래가 아님";run()});root.STUnitQuote=d=>{if(root.STQuote?.current(d)){quote=d;button.disabled=false;button.textContent="페이지의 국제 시세 기준값 적용"}else{quote=null;button.disabled=true;button.textContent="국제 시세 기준값 확인 불가"}};if(root.STUnitPending)root.STUnitQuote(root.STUnitPending)}run()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})(window);
