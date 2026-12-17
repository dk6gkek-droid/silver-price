(function(){
"use strict";
const DAY=86400000,OZ=31.1034768,UNITS=Object.freeze({don:3.75,g:1,oz:OZ,kg:1000});
const METALS=Object.freeze({XAG:{name:"은",path:"/",presets:[["9999","99.99",99.99],["999","99.9",99.9],["925","92.5",92.5]]},XAU:{name:"금",path:"/gold-price",presets:[["9999","99.99",99.99],["999","99.9",99.9],["18K","75",75],["14K 이론값","58.333333333333336",14/24*100],["585","58.5",58.5]]},XPT:{name:"백금",path:"/platinum-price",presets:[["Pt999","99.9",99.9],["Pt950","95",95],["Pt900","90",90]]},XPD:{name:"팔라듐",path:"/palladium-price",presets:[["Pd999","99.9",99.9],["Pd950","95",95]]}});
const pos=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const validTime=(s,now,max)=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&Date.parse(s)<=now+600000&&now-Date.parse(s)<=max;
const validDay=(s,now)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s&&Date.parse(s)<=now&&now-Date.parse(s)<=7*DAY;
function validateQuote(d,s,now=Date.now()){
 if(!Object.hasOwn(METALS,s))return null;
 if(s==="XAG"&&d?.version!=="v526"){d={version:"v526",symbol:s,priceUsd:d?.xagUsd,updatedAt:d?.updatedAt,fx:{usdKrw:d?.usdKrw,date:d?.fxDate},dataStatus:{quoteFetchedAt:d?.fetchedAt,quote:"fresh"}}}
 if(d?.version!=="v526"||d.symbol!==s||!pos(d.priceUsd)||!validTime(d.updatedAt,now,4*DAY)||!validTime(d.dataStatus?.quoteFetchedAt,now,2*DAY))return null;
 const fx=pos(d.fx?.usdKrw)&&validDay(d.fx?.date,now)?{usdKrw:d.fx.usdKrw,date:d.fx.date}:null;
 return {symbol:s,priceUsd:d.priceUsd,updatedAt:d.updatedAt,fx,fetchedAt:d.dataStatus.quoteFetchedAt,state:d.dataStatus.quote==="saved"?"saved":"confirmed"};
}
function calculate(amount,unit,purity,quote){
 if(!pos(amount)||amount>1e9||!Object.hasOwn(UNITS,unit)||!pos(purity)||purity>100)return null;
 const grams=amount*UNITS[unit],fine=grams*purity/100,usd=quote?fine/OZ*quote.priceUsd:null,krw=quote?.fx?usd*quote.fx.usdKrw:null,perGram=quote?.fx?quote.priceUsd/OZ*quote.fx.usdKrw:null;
 return {grams,fine,don:grams/3.75,oz:grams/OZ,usd:pos(usd)?usd:null,krw:pos(krw)?krw:null,perGram:pos(perGram)?perGram:null};
}
const $=id=>document.getElementById(id),form=$("mcalc-form");if(!form)return;
const snapshots={};try{const raw=JSON.parse(form.getAttribute("data-initial-quotes")||"{}");for(const s of Object.keys(METALS))snapshots[s]=raw[s]||null}catch{}
const errors={},getSymbol=()=>form.querySelector('input[name="metal"]:checked').value,amount=$("mcalc-amount"),unit=$("mcalc-unit"),preset=$("mcalc-preset"),purity=$("mcalc-purity"),refresh=$("mcalc-refresh");
const fmt=n=>n.toLocaleString("ko-KR",{maximumFractionDigits:8}),money=n=>n===null?"—":n<1?"1원 미만":Math.round(n).toLocaleString("ko-KR")+"원",usd=n=>n===null?"—":n<.01?"$0.01 미만":"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const set=(id,value)=>{$(id).textContent=value};
function options(s){preset.replaceChildren();for(const [label,value] of [["순금속 (100%)","100"],...METALS[s].presets.map(([n,v])=>[n+" ("+(v==="58.333333333333336"?"약 58.33":v)+"%)",v]),["직접 입력","custom"]]){const o=document.createElement("option");o.textContent=label;o.value=value;preset.append(o)}preset.value="100";purity.value="100"}
function render(){
 const s=getSymbol(),quote=validateQuote(snapshots[s],s),r=calculate(amount.valueAsNumber,unit.value,purity.valueAsNumber,quote);
 set("mcalc-name",METALS[s].name+" · 함량 가치");$("mcalc-detail").href=METALS[s].path;
 set("mcalc-price-time",quote?"가격 "+new Date(quote.updatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" (KST)"+(quote.fx?" · 환율 "+quote.fx.date:" · 환율 미확인"):"가격 기준시각 미확인");
 set("mcalc-spot",quote?usd(quote.priceUsd):"—");set("mcalc-status",quote?(errors[s]?"갱신 실패 · 유효한 이전 저장값":quote.state==="saved"?"최근 저장 시세":"시세 기준값 확인")+(quote.fx?"":" · 원화 환산 불가"):errors[s]?"시세 확인 불가 · 다시 확인해 주세요.":"유효한 저장 시세 없음 · 선택 금속 시세 다시 확인을 눌러 주세요.");
 set("mcalc-input-state",r?"":"중량은 0보다 크고 10억 이하, 순도는 0 초과 100% 이하로 입력해 주세요.");
 set("mcalc-krw",r?money(r.krw):"—");set("mcalc-usd",r?usd(r.usd):"—");set("mcalc-total",r?fmt(r.grams)+"g":"—");set("mcalc-fine",r?fmt(r.fine)+"g":"—");set("mcalc-convert",r?fmt(r.don)+"돈 / "+fmt(r.oz)+" oz t":"—");set("mcalc-pergram",r?money(r.perGram):"—");
}
let requested=new URLSearchParams(location.search).get("metal");if(Object.hasOwn(METALS,requested))form.querySelector('input[name="metal"][value="'+requested+'"]').checked=true;
options(getSymbol());
form.addEventListener("submit",e=>{e.preventDefault();render()});
form.addEventListener("change",e=>{if(e.target.name==="metal")options(getSymbol());if(e.target===preset&&preset.value!=="custom")purity.value=preset.value;render()});
amount.addEventListener("input",render);purity.addEventListener("input",()=>{preset.value="custom";render()});
for(const b of form.querySelectorAll("[data-weight]"))b.addEventListener("click",()=>{amount.value=b.dataset.weight;unit.value=b.dataset.unit;render()});
let busy=false;
refresh.addEventListener("click",async()=>{if(busy)return;busy=true;refresh.disabled=true;const s=getSymbol(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);set("mcalc-status",METALS[s].name+" 시세 확인 중");
 try{const r=await fetch(s==="XAG"?"/api/current?v=494":"/api/market-quote-v526?symbol="+s,{signal:controller.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("http");const d=await r.json();if(!validateQuote(d,s))throw Error("invalid");snapshots[s]=d;delete errors[s]}catch{errors[s]=true}finally{clearTimeout(timer);busy=false;refresh.disabled=false;render()}});
render();
})();