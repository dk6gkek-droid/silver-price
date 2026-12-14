/* JP-012: isolated hypothetical investment cost and NAV-gap tools. */
(()=>{"use strict";
function calculate(a){
 const range=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
 if(a.length!==10||!range(a[0],1,1e9)||!Number.isInteger(a[0])||!Number.isInteger(a[1])||!range(a[1],1,30)||!range(a[2],-100,1000)||!a.slice(3,9).every((v,i)=>range(v,0,[100,100,20,100,100,20][i]))||!range(a[9],0,100))throw Error("invalid");
 const [budget,years,change,pBuy,pSell,pAnnual,eBuy,eSell,eAnnual,hedgeCost]=a;
 const growth=1+change/100;
 const physical=budget/(1+pBuy/100)*growth*(1-pAnnual/100)**years*(1-pSell/100);
 const etf=budget/(1+eBuy/100)*growth*(1-eAnnual/100)**years*(1-eSell/100);
 const hedgedExtra=etf*(1-hedgeCost/100)**years;
 return [physical,physical-budget,(physical/budget-1)*100,etf,etf-budget,(etf/budget-1)*100,etf-physical,hedgedExtra];
}
function gap(price,nav){if(![price,nav].every(n=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=1e9))throw Error("invalid");return (price/nav-1)*100}
const fmt=(n,d=0)=>new Intl.NumberFormat("ja-JP",{minimumFractionDigits:d,maximumFractionDigits:d}).format(n);const $=id=>document.getElementById(id);
function bind(formId,resultId,statusId,fn){const form=$(formId),fields=[...form.querySelectorAll("input")],outputs=[...$(resultId).querySelectorAll("[data-unit]")],status=$(statusId);const clear=()=>outputs.forEach(el=>el.textContent="—");function run(){try{if(fields.some(el=>el.value.trim()===""||!el.checkValidity()))throw Error();const a=fn(fields.map(el=>Number(el.value)));outputs.forEach((el,i)=>el.textContent=fmt(a[i],el.dataset.unit==="%"?2:0)+el.dataset.unit);status.textContent="入力条件による仮の結果です。実績・将来の予測ではありません。"}catch{clear();status.textContent="空欄または入力範囲外の値があります。入力を確認してください。"}}form.addEventListener("submit",e=>{e.preventDefault();run()});form.addEventListener("input",()=>{clear();status.textContent="入力が変更されました。計算するを押してください。"});form.addEventListener("reset",()=>{clear();status.textContent="入力例に戻しました。計算するを押してください。"});run()}
bind("etf-cost","etf-results","etf-status",calculate);bind("nav-form","nav-results","nav-status",a=>[gap(...a)]);
})();