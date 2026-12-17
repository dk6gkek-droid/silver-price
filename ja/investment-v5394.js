(function(){
"use strict";
const metals=new Set(["all","gold","silver","platinum","palladium"]),nisa=new Set(["all","yes","check"]);
function matches(row,m,n){return metals.has(m)&&nisa.has(n)&&(m==="all"||row.metal===m)&&(n==="all"||row.nisa===n)}
function fee(amount,rate){return Number.isFinite(amount)&&amount>=1&&amount<=1e12&&Number.isFinite(rate)&&rate>=0&&rate<=100?amount*rate/100:null}
const $=id=>document.getElementById(id),m=$("ji-metal"),n=$("ji-nisa"),f=$("ji-cost-form");if(!m||!n||!f)return;
const rows=[...$("ji-products").querySelectorAll("[data-metal]")],a=$("ji-amount"),r=$("ji-rate"),label=$("ji-selected");
function filter(){let count=0;for(const row of rows){const ok=matches(row.dataset,m.value,n.value);row.hidden=!ok;if(ok)count++}$("ji-count").textContent=count+"銘柄";$("ji-empty").hidden=count!==0}
const fmt=v=>v.toLocaleString("ja-JP",{maximumFractionDigits:6}),yen=v=>v>0&&v<1?"1円未満":Math.round(v).toLocaleString("ja-JP")+"円";
function calculate(){const v=fee(a.valueAsNumber,r.valueAsNumber);$("ji-result").textContent=v===null?"入力値を確認":yen(v);$("ji-formula").textContent=v===null?"評価額1円〜1兆円、費用率0〜100%を入力してください。":fmt(a.valueAsNumber)+"円 × "+fmt(r.valueAsNumber)+"% = "+yen(v)}
m.addEventListener("change",filter);n.addEventListener("change",filter);$("ji-reset").addEventListener("click",()=>{m.value="all";n.value="all";filter()});
f.addEventListener("submit",e=>{e.preventDefault();calculate()});f.addEventListener("input",e=>{if(e.target===r)label.textContent="任意の費用率";calculate()});
for(const b of document.querySelectorAll("[data-ji-rate]"))b.addEventListener("click",()=>{r.value=b.dataset.jiRate;label.textContent=b.dataset.jiCode+"の公表費用";calculate();$("cost").scrollIntoView({block:"start"})});
const requested=new URLSearchParams(location.search).get("metal");if(metals.has(requested))m.value=requested;filter();calculate();
})();