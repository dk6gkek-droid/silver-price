/* JP-003: local JPY calculators. No network requests or storage. */
(function(root){
"use strict";
const OZ=31.1034768;
function n(v,min,max){
 if(v==null||String(v).trim()==="")throw Error("数値を入力してください。");
 const a=Number(v);if(!Number.isFinite(a)||a<min||a>max)throw Error("入力範囲を確認してください。");return a;
}
function weight(w,u,p){
 const unit=n(u,1,1000);if(![1,1000,OZ].includes(unit))throw Error("単位を選択してください。");
 const g=n(w,.0001,1000000)*unit,rate=n(p,.0001,10000000);
 if(g>100000000)throw Error("重さが計算範囲を超えています。");
 return {grams:g,value:g*rate};
}
function purity(w,p,g){
 const ratio=n(p,1,1000)/1000,base=weight(w,1,g);
 return {pure:base.grams*ratio,value:base.value*ratio,full:base.value};
}
function breakEven(b,s){
 const buy=n(b,1,1e12),sell=n(s,0,1e12);
 if(!Number.isInteger(buy)||!Number.isInteger(sell))throw Error("金額は1円単位で入力してください。");
 return {profit:sell-buy,rate:(sell-buy)/buy*100,target:buy,needed:sell===0?null:Math.max(0,(buy/sell-1)*100)};
}
const yen=x=>new Intl.NumberFormat("ja-JP",{style:"currency",currency:"JPY",maximumFractionDigits:0}).format(x);
const signed=x=>x>0?"+"+yen(x):yen(x);
const pct=x=>(x>0?"+":"")+x.toFixed(2)+"%";
const grams=x=>x.toLocaleString("ja-JP",{maximumFractionDigits:8})+"g";
root.STJapanMath={weight,purity,breakEven};
if(typeof document==="undefined")return;
const $=id=>document.getElementById(id);
const val=id=>$(id).value;
const configs=[
 {id:"jp-weight-tool",price:"jpWG",outputs:["jpWGOut","jpWV"],calc(){const x=weight(val("jpW"),val("jpWU"),val("jpWG"));return [grams(x.grams),yen(x.value)]}},
 {id:"jp-purity-tool",price:"jpPG",outputs:["jpPure","jpPV","jpPFull"],calc(){const x=purity(val("jpPW"),val("jpPP"),val("jpPG"));return [grams(x.pure),yen(x.value),yen(x.full)]}},
 {id:"jp-break-tool",outputs:["jpLoss","jpLossRate","jpTarget","jpNeeded"],calc(){const x=breakEven(val("jpBuy"),val("jpSell"));return [signed(x.profit),pct(x.rate),yen(x.target),x.needed===null?"算出不可（手取額0円）":x.needed===0?"0.00%（回収済み）":x.needed.toFixed(2)+"%"]}}
];
function start(){
 const states=[];
 for(const c of configs){
  const form=$(c.id+"-form"),status=$(c.id+"-status"),source=$(c.id+"-source"),button=$(c.id+"-use");
  if(!form||!status||!source)continue;
  function run(){try{const result=c.calc();c.outputs.forEach((id,i)=>$(id).textContent=result[i]);status.textContent="入力値に基づく計算結果です。";status.dataset.state="ok"}catch(e){c.outputs.forEach(id=>$(id).textContent="—");status.textContent=e.message||"入力値を確認してください。";status.dataset.state="error"}}
  form.addEventListener("submit",e=>{e.preventDefault();run()});
  form.addEventListener("input",e=>{if(!e.target.matches("input,select"))return;if(!c.price||e.target.id===c.price||source.dataset.kind!=="reference"){source.dataset.kind="manual";source.textContent="入力された数値による試算です。実際の取引価格ではありません。"}run()});
  if(button&&c.price){
   button.addEventListener("click",()=>{
    const q=root.STJapanCurrent;
    if(!root.STJapanQuote?.valid(q)){sync();return}
    $(c.price).value=String(q.jpyPerGram);
    source.dataset.kind="reference";
    source.textContent=(q.status==="saved"?"保存された参考価格":"円換算参考価格")+"を使用。"+root.STJapanQuote.view(q).jpTime+"。実際の取引価格ではありません。";
    run();
   });
   states.push(button);
  }
  run();
 }
 function sync(){const valid=!!root.STJapanQuote?.valid(root.STJapanCurrent);for(const b of states){b.disabled=!valid;b.textContent=valid?"上の参考価格を使う":"参考価格を取得できません（手入力可）"}}
 root.addEventListener("st-japan-quote",sync);
 sync();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})(window);
