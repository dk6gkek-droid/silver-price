(function(){
"use strict";
const allowedMetal=new Set(["all","gold","silver","platinum","palladium"]),allowedMarket=new Set(["all","KR","US"]);
function matches(row,metal,market){return allowedMetal.has(metal)&&allowedMarket.has(market)&&(metal==="all"||row.metal===metal)&&(market==="all"||row.market===market)}
function feeValue(amount,rate){return Number.isFinite(amount)&&amount>=1&&amount<=1e12&&Number.isFinite(rate)&&rate>=0&&rate<=100?amount*rate/100:null}
const $=id=>document.getElementById(id),metal=$("mi-metal"),market=$("mi-market"),form=$("mi-cost-form");
if(!metal||!market||!form)return;
const rows=[...$("mi-rows").querySelectorAll("tr")];
function filter(){let count=0;for(const r of rows){const show=matches(r.dataset,metal.value,market.value);r.hidden=!show;if(show)count++}$("mi-count").textContent="대표 상품 "+count+"개";$("mi-empty").hidden=count!==0}
metal.addEventListener("change",filter);market.addEventListener("change",filter);$("mi-reset").addEventListener("click",()=>{metal.value="all";market.value="all";filter()});
const fmt=n=>n.toLocaleString("ko-KR",{maximumFractionDigits:6});
function calculate(){const a=$("mi-amount").valueAsNumber,r=$("mi-rate").valueAsNumber,v=feeValue(a,r);$("mi-result").textContent=v===null?"입력값 확인":v>0&&v<1?"1원 미만":Math.round(v).toLocaleString("ko-KR")+"원";$("mi-formula").textContent=v===null?"평가액 1원~1조원, 비용률 0~100%를 입력하세요.":fmt(a)+"원 × "+fmt(r)+"% = "+(v>0&&v<1?"1원 미만":Math.round(v).toLocaleString("ko-KR")+"원")}
form.addEventListener("submit",e=>{e.preventDefault();calculate()});form.addEventListener("input",calculate);
for(const b of document.querySelectorAll("[data-mi-rate]"))b.addEventListener("click",()=>{$("mi-rate").value=b.dataset.miRate;calculate()});
const requested=new URLSearchParams(location.search).get("metal");if(allowedMetal.has(requested))metal.value=requested;filter();calculate();
})();