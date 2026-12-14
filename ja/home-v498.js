/* JP-002: validated JPY reference quote, no invented default values. */
(function(root){
"use strict";
const OZ=31.1034768,DAY=86400000;
const finitePositive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const dateOnly=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const time=s=>typeof s==="string"?Date.parse(s):NaN;
function valid(d,now=Date.now()){
 if(!d||d.currency!=="JPY"||!["reference","saved"].includes(d.status)||![d.xagUsd,d.usdJpy,d.jpyPerGram].every(finitePositive)||!dateOnly(d.fxDate))return false;
 const quoteAge=now-time(d.updatedAt),fxAge=now-time(d.fxDate),fetchAge=now-time(d.fetchedAt);
 return [quoteAge,fxAge,fetchAge].every(Number.isFinite)&&quoteAge>=-600000&&quoteAge<=4*DAY&&fxAge>=-DAY&&fxAge<=7*DAY&&fetchAge>=-600000&&fetchAge<=2*DAY&&Math.abs(d.jpyPerGram/(d.xagUsd*d.usdJpy/OZ)-1)<1e-8
}
const yen=(n,digits=0)=>new Intl.NumberFormat("ja-JP",{style:"currency",currency:"JPY",minimumFractionDigits:digits,maximumFractionDigits:digits}).format(n);
function view(d,now=Date.now()){
 if(!valid(d,now))throw Error("invalid JPY quote");
 return {jpG:yen(d.jpyPerGram,2),jp100:yen(d.jpyPerGram*100),jp500:yen(d.jpyPerGram*500),jpKg:yen(d.jpyPerGram*1000),jpOz:yen(d.jpyPerGram*OZ),jpUsd:"$"+d.xagUsd.toFixed(2),jpFx:d.usdJpy.toFixed(2)+"円",jpTime:"銀価格の基準時刻："+new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(d.updatedAt))+"（日本時間）／ 為替の基準日："+d.fxDate,jpStatus:d.status==="saved"?"保存された参考価格":now-time(d.updatedAt)>DAY?"直近の取得済み参考価格":"円換算参考価格",state:d.status==="saved"||now-time(d.updatedAt)>DAY?"saved":"reference"}
}
root.STJapanQuote={valid,view};
if(typeof document==="undefined")return;
const $=id=>document.getElementById(id);
function render(d){
 const a=view(d);for(const [id,value] of Object.entries(a))if(id!=="state")$(id).textContent=value;
 $("jpStatus").dataset.state=a.state;
}
async function load(){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
 try{const res=await fetch("/api/current-jpy",{signal:controller.signal,headers:{Accept:"application/json"}});if(!res.ok)throw Error();const d=await res.json();render(d);root.STJapanCurrent=d}
 catch{for(const id of ["jp100","jp500","jpKg","jpOz","jpUsd","jpFx"])$(id).textContent="—";$("jpG").textContent="取得できません";$("jpStatus").textContent="参考価格を取得できません";$("jpStatus").dataset.state="error";$("jpTime").textContent="有効な価格データがありません。時間をおいて再度ご確認ください。";root.STJapanCurrent=null}
 finally{clearTimeout(timer);root.dispatchEvent(new Event("st-japan-quote"))}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load);else load();
})(typeof window!=="undefined"?window:globalThis);
