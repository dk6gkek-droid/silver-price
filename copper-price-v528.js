/* V52.8: show unverified HG raw response only inside diagnostics. No unit conversion or history calls. */
(function(){
"use strict";
const $=id=>document.getElementById(id),DAY=86400000;
let busy=false;
function recent(v,max,now){return typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=now+600000&&now-Date.parse(v)<=max}
function validate(d,now=Date.now()){
 if(d?.version!=="v526"||d.symbol!=="HG"||d.nativeCurrency!=="USD"||d.nativeUnit!==null||d.unitStatus!=="unverified"||d.krw!==null||d.fx!==null||typeof d.priceUsd!=="number"||!Number.isFinite(d.priceUsd)||d.priceUsd<=0||!recent(d.updatedAt,4*DAY,now)||!recent(d.dataStatus?.quoteFetchedAt,2*DAY,now)||!["fresh","cached","saved"].includes(d.dataStatus?.quote))throw Error("invalid HG diagnostic");
 return d;
}
async function load(){
 if(busy)return;busy=true;const b=$("cu-retry");b.disabled=true;$("cu-raw").textContent="—";$("cu-state").textContent="조회 중";$("cu-date").textContent="원본 응답을 확인하고 있습니다.";
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);
 try{const r=await fetch("/api/market-quote-v526?symbol=HG",{signal:ctrl.signal,cache:"no-store",headers:{Accept:"application/json"}});if(!r.ok)throw Error("unavailable");const d=validate(await r.json());$("cu-raw").textContent=d.priceUsd.toLocaleString("en-US",{minimumFractionDigits:4,maximumFractionDigits:6})+" USD · 중량 단위 미확정";$("cu-state").textContent=d.dataStatus.quote==="saved"?"저장 원본 수신":"원본 수신";$("cu-date").textContent="원본 기준시각: "+new Date(d.updatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" (한국시간). 시세 환산에는 사용하지 않습니다."}
 catch{$("cu-state").textContent="조회 불가";$("cu-date").textContent="원본 응답을 확인하지 못했습니다. 산업 분석 자료는 계속 읽을 수 있습니다."}
 finally{clearTimeout(timer);busy=false;b.disabled=false}
}
$("cu-retry").addEventListener("click",load);load();
})();