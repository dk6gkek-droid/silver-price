(function(){
"use strict";
const METALS=["XAG","XAU","XPT","XPD"],DAY=86400000,OZ=31.1034768;
const pos=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const time=(s,now,max)=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&Date.parse(s)<=now+600000&&now-Date.parse(s)<=max;
const fxDate=(s,now)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s&&Date.parse(s)<=now&&now-Date.parse(s)<=7*DAY;
function validated(d,s,now=Date.now()){
 if(s==="XAG"&&d?.version!=="v526"){if(!pos(d?.xagUsd)||!time(d.updatedAt,now,4*DAY)||!time(d.fetchedAt,now,2*DAY))throw Error("invalid silver");
  const fx=pos(d.usdKrw)&&fxDate(d.fxDate,now)?{usdKrw:d.usdKrw,date:d.fxDate}:null;
  d={version:"v526",symbol:s,priceUsd:d.xagUsd,updatedAt:d.updatedAt,fx,krw:fx?{perGram:d.xagUsd*fx.usdKrw/OZ,perDon:d.xagUsd*fx.usdKrw/OZ*3.75}:null,dataStatus:{quoteFetchedAt:d.fetchedAt,quote:d.snapshotStatus==="saved"?"saved":"fresh"}};
 }
 if(d?.version!=="v526"||d.symbol!==s||!pos(d.priceUsd)||!time(d.updatedAt,now,4*DAY)||!time(d.dataStatus?.quoteFetchedAt,now,2*DAY))throw Error("invalid quote");
 const fx=d.fx&&pos(d.fx.usdKrw)&&fxDate(d.fx.date,now)?d.fx:null;
 const g=fx?d.priceUsd*fx.usdKrw/OZ:null;
 const k=d.krw&&pos(g)&&pos(d.krw.perGram)&&pos(d.krw.perDon)&&Math.abs(d.krw.perGram/g-1)<1e-8&&Math.abs(d.krw.perDon/(g*3.75)-1)<1e-8?{perGram:g,perDon:g*3.75}:null;
 return {priceUsd:d.priceUsd,updatedAt:d.updatedAt,fx:k?fx:null,krw:k,state:d.dataStatus.quote};
}
const won=n=>pos(n)?Math.round(n).toLocaleString("ko-KR")+"원":"—",usd=n=>pos(n)?"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
const root=document.getElementById("home-metal-overview");if(!root)return;
const button=root.querySelector("#hm-refresh"),state=root.querySelector("#hm-state"),last={};
for(const s of METALS){try{const card=root.querySelector('[data-hm-symbol="'+s+'"]');last[s]=JSON.parse(card.getAttribute("data-hm-snapshot")||"null")}catch{last[s]=null}}
const fxWon=n=>n.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2})+"원";
const stamp=d=>new Date(d).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
function updateAge(card,d){
 const age=Date.now()-Date.parse(d?.updatedAt);
 const badge=card.querySelector('[data-hm="age"]');
 if(badge)badge.hidden=!(age>=3*3600000);
}
function render(card,d){
 updateAge(card,d);
 const put=(k,v)=>{card.querySelector('[data-hm="'+k+'"]').textContent=v};
 put("don",won(d.krw?.perDon));put("gram",won(d.krw?.perGram));put("usd",usd(d.priceUsd));put("time","가격 "+stamp(d.updatedAt)+" (KST)"+(d.fx?" · 참고환율 "+fxWon(d.fx.usdKrw)+" ("+d.fx.date+")":""));
 put("status",(Date.now()-Date.parse(d.updatedAt)>DAY?"24시간 초과 · ":"")+(d.state==="saved"?"최근 저장 시세":"가격 기준값 확인")+(d.krw?"":" · 환율 확인 필요"));
}
function unavailable(card,s){
 try{const d=validated(last[s],s);render(card,d);card.querySelector('[data-hm="status"]').textContent=(Date.now()-Date.parse(d.updatedAt)>DAY?"24시간 초과 · ":"")+"갱신 실패 · 유효한 이전 저장값"+(d.krw?"":" · 환율 확인 필요")}
 catch{last[s]=null;updateAge(card,null);for(const k of ["don","gram","usd"])card.querySelector('[data-hm="'+k+'"]').textContent="—";card.querySelector('[data-hm="time"]').textContent="유효한 가격 기준시각 없음";card.querySelector('[data-hm="status"]').textContent="시세 확인 불가"}
}
// Expose only a validated complete initial quote to the deferred home script.
try{
 const d=validated(last.XAG,"XAG");
 if(d.krw)window.STOverviewSilver={xagUsd:d.priceUsd,updatedAt:d.updatedAt,usdKrw:d.fx.usdKrw,
  fxDate:d.fx.date,fetchedAt:last.XAG.dataStatus.quoteFetchedAt,snapshotStatus:"saved"};
}catch{}
window.addEventListener("st:silver-current",e=>{
 try{const raw=e.detail?.quote,d=validated(raw,"XAG"),card=root.querySelector('[data-hm-symbol="XAG"]');
  if(!window.STHomeSilver&&last.XAG&&Date.parse(last.XAG.updatedAt)>Date.parse(d.updatedAt))return;
  last.XAG=raw;if(e.detail.stale)d.state="saved";render(card,d)
 }catch{}
});
// Re-evaluate the badge on long visits without requesting new quotes.
function refreshAges(){
 for(const s of METALS)updateAge(root.querySelector('[data-hm-symbol="'+s+'"]'),last[s]);
}
refreshAges();
setInterval(refreshAges,60000);
document.addEventListener("visibilitychange",refreshAges);
let busy=false;
button.addEventListener("click",async()=>{
 if(busy)return;busy=true;button.disabled=true;state.textContent="네 금속의 기존 시세 API를 확인 중입니다.";
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);
 try{
  const results=await Promise.allSettled(METALS.map(async s=>{
   const card=root.querySelector('[data-hm-symbol="'+s+'"]');
   try{const r=await fetch(s==="XAG"?"/api/current?v=547":"/api/market-quote-v526?symbol="+s,{cache:"no-store",signal:controller.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("http");const raw=await r.json(),d=validated(raw,s);
    if(s==="XAG"){
     if(!d.krw||!window.STHomeSilver?.refresh(raw))throw Error("silver refresh rejected");
     return true;
    }
    if(Date.parse(last[s]?.updatedAt)>Date.parse(d.updatedAt))throw Error("older quote");
    last[s]=raw;render(card,d);return d.krw!==null}
   catch{if(s==="XAG")window.STHomeSilver?.failed();unavailable(card,s);return false}
  }));
  const ok=results.filter(r=>r.status==="fulfilled"&&r.value).length;
  state.textContent=(ok===4?"네 금속의 원화 환산값을 확인했습니다.":ok+"개 금속 원화 환산값 확인 · 나머지는 환율 또는 시세 연결 확인 필요.")+" 동일 시점 가격이 아닙니다. 금속별 가격 기준시각과 환율 기준일을 확인하세요.";
 }finally{clearTimeout(timer);busy=false;button.disabled=false}
});
})();
