(function(){
"use strict";
const DAY=86400000,OZ=31.1034768,SYMBOLS=["XAG","XAU","XPT","XPD"],NAMES={XAG:"銀",XAU:"金",XPT:"プラチナ",XPD:"パラジウム"};
const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const recent=(s,now,max)=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&Date.parse(s)<=now+600000&&now-Date.parse(s)<=max;
const day=(s,now)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s&&Date.parse(s)<=now&&now-Date.parse(s)<=7*DAY;
function validate(d,s,now=Date.now()){
 if(!SYMBOLS.includes(s))return null;
 if(s==="XAG"&&d?.currency==="JPY"){
  if(!["reference","saved"].includes(d.status)||!positive(d.xagUsd)||!positive(d.usdJpy)||!positive(d.jpyPerGram)||Math.abs(d.jpyPerGram/(d.xagUsd*d.usdJpy/OZ)-1)>1e-8)return null;
  d={version:"jp539",symbol:s,priceUsd:d.xagUsd,updatedAt:d.updatedAt,quoteFetchedAt:d.fetchedAt,quoteState:d.status,fxFetchedAt:d.fxFetchedAt??d.fetchedAt,fx:{usdJpy:d.usdJpy,date:d.fxDate}}
 }
 if(d?.version!=="jp539"||d.symbol!==s||!positive(d.priceUsd)||!recent(d.updatedAt,now,4*DAY)||!recent(d.quoteFetchedAt,now,2*DAY))return null;
 const fx=positive(d.fx?.usdJpy)&&day(d.fx.date,now)&&recent(d.fxFetchedAt??d.quoteFetchedAt,now,2*DAY)?d.fx:null,g=fx?d.priceUsd*fx.usdJpy/OZ:null;
 return {priceUsd:d.priceUsd,updatedAt:d.updatedAt,fx,perGram:positive(g)?g:null,state:d.quoteState==="saved"||d.fxState==="saved"||now-Date.parse(d.updatedAt)>DAY?"saved":"reference"};
}
const root=document.getElementById("jp-metal-overview");if(!root)return;
const cards=Object.fromEntries(SYMBOLS.map(s=>[s,root.querySelector('[data-jmo-symbol="'+s+'"]')])),snapshots={};
const yen=n=>positive(n)?n.toLocaleString("ja-JP",{maximumFractionDigits:2})+"円":"—",usd=n=>positive(n)?"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
const stamp=d=>new Date(d).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
function render(s,failed=false){
 const d=validate(snapshots[s],s),card=cards[s],put=(k,v)=>{card.querySelector('[data-jmo="'+k+'"]').textContent=v};
 put("gram",yen(d?.perGram));put("100g",yen(d?.perGram===null?null:d?.perGram*100));put("usd",usd(d?.priceUsd));
 put("time",d?"価格 "+stamp(d.updatedAt)+" JST"+(d.fx?" ・為替 "+d.fx.date+"（1 USD＝"+d.fx.usdJpy.toLocaleString("ja-JP",{maximumFractionDigits:6})+"円）":" ・為替未確認"):"価格基準日時：未確認");
 put("status",d?(failed?"更新失敗・有効な保存値":d.state==="saved"?"保存参考価格":"参考価格")+(d.perGram?"":"・円換算不可"):failed?"価格取得不可":"有効な保存値なし");
 return !!d?.perGram;
}
for(const s of SYMBOLS){try{snapshots[s]=JSON.parse(cards[s].getAttribute("data-jmo-snapshot")||"null")}catch{snapshots[s]=null}render(s)}
// Reuse the existing silver response locally; no extra HTTP request.
function propagateFx(raw,now=Date.now()){
 const d=validate(raw,"XAG",now),t=raw?.fxFetchedAt??raw?.fetchedAt;
 if(!d?.fx||!recent(t,now,2*DAY))return;
 for(const s of SYMBOLS.slice(1)){
  const old=snapshots[s],v=validate(old,s,now);if(!v)continue;
  const oldTime=old.fxFetchedAt??old.quoteFetchedAt;
  if(v.fx&&(v.fx.date>d.fx.date||v.fx.date===d.fx.date&&Date.parse(oldTime)>Date.parse(t)))continue;
  snapshots[s]={...old,fx:d.fx,fxFetchedAt:t,fxState:raw.fxState||"saved"};render(s);
 }
}
function silver(){
 const raw=window.STJapanCurrent,d=validate(raw,"XAG"),old=validate(snapshots.XAG,"XAG");
 if(d&&(!old||Date.parse(d.updatedAt)>=Date.parse(old.updatedAt))){snapshots.XAG=raw;render("XAG")}
 else if(!d)render("XAG",true);
 if(d)propagateFx(raw);
}
window.addEventListener("st-japan-quote",silver);
if(window.STJapanCurrent!==undefined)silver();
const button=root.querySelector("#jmo-refresh"),state=root.querySelector("#jmo-state");
let busy=false;
button.addEventListener("click",async()=>{
 if(busy)return;busy=true;button.disabled=true;state.textContent="金・プラチナ・パラジウムの参考価格を確認しています。";
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),35000);
 try{
  const result=await Promise.allSettled(SYMBOLS.slice(1).map(async s=>{
   try{const r=await fetch("/api/jp-metals-v539?kind=quote&symbol="+s,{signal:ctrl.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("http");const raw=await r.json();if(!validate(raw,s))throw Error("invalid");snapshots[s]=raw;return render(s)}
   catch{render(s,true);return false}
  }));
  const n=result.filter(r=>r.status==="fulfilled"&&r.value).length;
  state.textContent=n===3?"3金属の円換算価格を確認しました。":"3金属のうち"+n+"金属の円換算価格を確認しました。未確認の価格は時間をおいて再取得してください。";
 }finally{clearTimeout(timer);busy=false;button.disabled=false}
});
})();