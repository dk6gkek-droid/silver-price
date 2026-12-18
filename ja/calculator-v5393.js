(function(){
"use strict";
const DAY=86400000,OZ=31.1034768,UNITS=Object.freeze({g:1,kg:1000,oz:OZ});
const METALS=Object.freeze({XAG:{name:"銀",path:"/ja/",presets:[["SV999.9",99.99],["SV999",99.9],["SV950",95],["SV925",92.5],["SV900",90],["SV800",80]]},XAU:{name:"金",path:"/ja/gold-price/",presets:[["K24（理論値）",100],["999.9",99.99],["999",99.9],["K22（理論値）",22/24*100],["K18",75],["K14（理論値）",14/24*100],["585",58.5],["K10（理論値）",10/24*100]]},XPT:{name:"プラチナ",path:"/ja/platinum-price/",presets:[["Pt999",99.9],["Pt950",95],["Pt900",90],["Pt850",85]]},XPD:{name:"パラジウム",path:"/ja/palladium-price/",presets:[["Pd999",99.9],["Pd950",95]]}});
const pos=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const validTime=(s,now,max)=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&Date.parse(s)<=now+600000&&now-Date.parse(s)<=max;
const validDay=(s,now)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s&&Date.parse(s)<=now&&now-Date.parse(s)<=7*DAY;
function validateQuote(d,s,now=Date.now()){
 if(!Object.hasOwn(METALS,s))return null;
 if(s==="XAG"&&d?.currency==="JPY"){
  if(!["reference","saved"].includes(d.status)||!pos(d.xagUsd)||!pos(d.usdJpy)||!pos(d.jpyPerGram)||Math.abs(d.jpyPerGram/(d.xagUsd*d.usdJpy/OZ)-1)>1e-8)return null;
  d={version:"jp539",symbol:s,priceUsd:d.xagUsd,updatedAt:d.updatedAt,quoteFetchedAt:d.fetchedAt,fxFetchedAt:d.fxFetchedAt??d.fetchedAt,fx:{usdJpy:d.usdJpy,date:d.fxDate},fxState:d.fxState,quoteState:d.status==="saved"?"saved":"confirmed"}}
 if(d?.version!=="jp539"||d.symbol!==s||!pos(d.priceUsd)||!validTime(d.updatedAt,now,4*DAY)||!validTime(d.quoteFetchedAt,now,2*DAY))return null;
 const fx=pos(d.fx?.usdJpy)&&validDay(d.fx.date,now)&&validTime(d.fxFetchedAt??d.quoteFetchedAt,now,2*DAY)?{usdJpy:d.fx.usdJpy,date:d.fx.date}:null;
 return {symbol:s,priceUsd:d.priceUsd,updatedAt:d.updatedAt,fx,state:d.quoteState==="saved"||d.fxState==="saved"||now-Date.parse(d.updatedAt)>DAY?"saved":"confirmed"};
}
function calculate(amount,unit,purity,quote){
 if(!pos(amount)||!Object.hasOwn(UNITS,unit)||!pos(purity)||purity>100)return null;
 const grams=amount*UNITS[unit];if(!pos(grams)||grams>1e6)return null;
 const fine=grams*purity/100,usd=quote?fine/OZ*quote.priceUsd:null,jpy=quote?.fx?usd*quote.fx.usdJpy:null,perGram=quote?.fx?quote.priceUsd/OZ*quote.fx.usdJpy:null;
 return {grams,fine,kg:grams/1000,oz:grams/OZ,usd:pos(usd)?usd:null,jpy:pos(jpy)?jpy:null,perGram:pos(perGram)?perGram:null};
}
const $=id=>document.getElementById(id),form=$("mcalc-form");if(!form)return;
const snapshots={};try{const raw=JSON.parse(form.getAttribute("data-initial-quotes")||"{}");for(const s of Object.keys(METALS))snapshots[s]=raw[s]||null}catch{}
const errors={},getSymbol=()=>form.querySelector('input[name="metal"]:checked').value,amount=$("mcalc-amount"),unit=$("mcalc-unit"),preset=$("mcalc-preset"),purity=$("mcalc-purity"),refresh=$("mcalc-refresh");
const fmt=n=>n.toLocaleString("ja-JP",{maximumFractionDigits:8}),money=n=>n===null?"—":n<.01?"0.01円未満":n.toLocaleString("ja-JP",{maximumFractionDigits:2})+"円",usd=n=>n===null?"—":n<.01?"$0.01未満":"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const set=(id,value)=>{$(id).textContent=value};
function options(s){preset.replaceChildren();const choices=[["純金属（100%）",100],...METALS[s].presets.map(([n,v])=>[n+"（"+(Number.isInteger(v)||Math.round(v*100)===v*100?String(v):"約"+v.toFixed(2))+"%）",v]),["直接入力","custom"]];for(const [label,value] of choices){const o=document.createElement("option");o.textContent=label;o.value=String(value);preset.append(o)}preset.selectedIndex=0;purity.value="100"}
function render(){
 const s=getSymbol(),quote=validateQuote(snapshots[s],s),r=calculate(amount.valueAsNumber,unit.value,purity.valueAsNumber,quote);
 set("mcalc-name",METALS[s].name+"・含有金属の価値");$("mcalc-detail").href=METALS[s].path;
 set("mcalc-price-time",quote?"価格基準 "+new Date(quote.updatedAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})+" JST"+(quote.fx?" ・為替基準日 "+quote.fx.date+"（1 USD＝"+quote.fx.usdJpy.toLocaleString("ja-JP",{maximumFractionDigits:6})+"円）":" ・為替未確認"):"価格基準日時：未確認");
 set("mcalc-spot",quote?usd(quote.priceUsd):"—");set("mcalc-status",quote?(errors[s]?"更新失敗・有効な保存値":quote.state==="saved"?"保存参考価格":"参考価格")+(quote.fx?"":" ・円換算不可"):errors[s]?"価格取得不可。再度お試しください。":"有効な保存値なし。参考価格を更新してください。");
 set("mcalc-input-state",r?"":"重さは0より大きく1,000kg以下、純度は0より大きく100%以下で入力してください。");
 set("mcalc-jpy",r?money(r.jpy):"—");set("mcalc-usd",r?usd(r.usd):"—");set("mcalc-total",r?fmt(r.grams)+"g":"—");set("mcalc-fine",r?fmt(r.fine)+"g":"—");set("mcalc-convert",r?fmt(r.kg)+"kg / "+fmt(r.oz)+" oz t":"—");set("mcalc-pergram",r?money(r.perGram):"—");
}
const requested=new URLSearchParams(location.search).get("metal");if(Object.hasOwn(METALS,requested))form.querySelector('input[name="metal"][value="'+requested+'"]').checked=true;
options(getSymbol());form.addEventListener("submit",e=>{e.preventDefault();render()});
form.addEventListener("change",e=>{if(e.target.name==="metal")options(getSymbol());if(e.target===preset&&preset.value!=="custom")purity.value=preset.value;render()});
amount.addEventListener("input",render);purity.addEventListener("input",()=>{preset.value="custom";render()});
for(const b of form.querySelectorAll("[data-weight]"))b.addEventListener("click",()=>{amount.value=b.dataset.weight;unit.value=b.dataset.unit;render()});
let busy=false;
refresh.addEventListener("click",async()=>{if(busy)return;busy=true;refresh.disabled=true;const s=getSymbol(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);set("mcalc-status",METALS[s].name+"の価格を確認中");
 try{const r=await fetch(s==="XAG"?"/api/current-jpy":"/api/jp-metals-v539?kind=quote&symbol="+s,{signal:controller.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("http");const d=await r.json();if(!validateQuote(d,s))throw Error("invalid");snapshots[s]=d;delete errors[s]}catch{errors[s]=true}finally{clearTimeout(timer);busy=false;refresh.disabled=false;render()}});
render();
})();