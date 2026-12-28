(function(){
"use strict";
const DAY=86400000,OZ=31.1034768,positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const recent=(s,now,max)=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&Date.parse(s)<=now+600000&&now-Date.parse(s)<=max;
const day=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;
function checkQuote(d,s,now=Date.now()){
 if(d?.version!=="jp539"||d.symbol!==s||!positive(d.priceUsd)||!recent(d.updatedAt,now,4*DAY)||!recent(d.quoteFetchedAt,now,2*DAY))return null;
 const f=d.fx&&positive(d.fx.usdJpy)&&day(d.fx.date)&&Date.parse(d.fx.date)<=now&&now-Date.parse(d.fx.date)<=7*DAY&&recent(d.fxFetchedAt??d.quoteFetchedAt,now,2*DAY)?d.fx:null;
 const g=f?d.priceUsd*f.usdJpy/OZ:null;return {...d,fx:f,jpy:positive(g)?{perGram:g,per100g:g*100,perKg:g*1000}:null}
}
function checkHistory(d,s,c,days,now=Date.now()){
 if(d?.version!=="jp539"||d.symbol!==s||d.currency!==c||d.days!==days||d.unit!==(c==="JPY"?"JPY/g":"USD/oz")||!recent(d.quoteFetchedAt,now,7*DAY)||c==="JPY"&&!recent(d.fxFetchedAt,now,7*DAY))return null;
 const p=d.period;if(!day(p?.requestedFrom)||!day(p.requestedTo)||(Date.parse(p.requestedTo)-Date.parse(p.requestedFrom))/DAY+1!==days||!day(p.actualFrom)||!day(p.actualTo)||p.actualFrom<p.requestedFrom||p.actualTo>p.requestedTo||!Array.isArray(d.points)||!d.points.length||d.points.length>400||!Number.isInteger(p.observations)||p.observations<d.points.length)return null;
 let last="";for(const r of d.points){if(!day(r.date)||r.date<=last||r.date<p.actualFrom||r.date>p.actualTo||!positive(r.price))return null;last=r.date}
 if(d.points[0].date!==p.actualFrom||last!==p.actualTo)return null;
 if(p.complete){const t=d.stats;if(!t||!Number.isFinite(t.returnPct)||Math.abs(t.returnPct-(d.points.at(-1).price/d.points[0].price-1)*100)>1e-6||!Number.isFinite(t.mddPct)||t.mddPct>0||t.mddPct<=-100||p.observations<Math.max(2,Math.ceil(days*.55))||![p.startGapDays,p.endGapDays,p.maxGapDays].every(Number.isFinite)||p.maxGapDays<1||p.startGapDays<0||p.startGapDays>7||p.endGapDays<0||p.endGapDays>7||p.maxGapDays>14||!day(t.peakDate)||!day(t.troughDate)||t.peakDate>t.troughDate||t.peakDate<p.actualFrom||t.troughDate>p.actualTo||t.recoveryDate!==null&&(!day(t.recoveryDate)||t.recoveryDate<=t.troughDate||t.recoveryDate>p.actualTo||t.recoveryDays!==(Date.parse(t.recoveryDate)-Date.parse(t.troughDate))/DAY))return null}else if(d.stats!==null)return null;
 return d;
}
function fineMass(w,p){return positive(w)&&w<=1e6&&positive(p)&&p<=100?w*p/100:null}
const $=id=>document.getElementById(id),main=$("main");if(!main)return;
const s=main.dataset.symbol;if(!["XAU","XPT","XPD"].includes(s))return;
const yen=n=>positive(n)?(n<.01?"0.01円未満":n.toLocaleString("ja-JP",{maximumFractionDigits:2})+"円"):"—",usd=n=>positive(n)?"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):"—",set=(id,t)=>{$(id).textContent=t};
let quote=null;try{quote=JSON.parse($("jp-metal-quote").getAttribute("data-quote")||"null")}catch{}
function calc(){const fine=fineMass($("jm-weight").valueAsNumber,$("jm-purity").valueAsNumber),q=checkQuote(quote,s);set("jm-fine",fine===null?"入力値を確認":fine.toLocaleString("ja-JP",{maximumFractionDigits:8})+"g");set("jm-value",fine===null?"—":yen(fine*q?.jpy?.perGram))}
function renderQuote(failed=false){const q=checkQuote(quote,s);set("jm-gram",yen(q?.jpy?.perGram));set("jm-100g",yen(q?.jpy?.per100g));set("jm-kg",yen(q?.jpy?.perKg));set("jm-usd",usd(q?.priceUsd));set("jm-fx",q?.fx?q.fx.usdJpy.toLocaleString("ja-JP",{maximumFractionDigits:4}):"—");set("jm-time",q?"価格基準 "+new Date(q.updatedAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})+" JST"+(q.fx?" ・為替基準日 "+q.fx.date:" ・為替未確認"):"価格基準日時：未確認");set("jm-status",q?(failed?"更新失敗・有効な保存値":q.quoteState==="saved"?"保存参考価格":"参考価格")+(q.jpy?"":" ・円換算不可"):failed?"取得できません。再度お試しください。":"保存値なし。参考価格を更新してください。");calc()}
async function request(params){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),75000);try{const r=await fetch("/api/jp-metals-v539?"+params,{signal:ctrl.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("http");return await r.json()}finally{clearTimeout(timer)}}
$("jm-refresh").addEventListener("click",async()=>{const b=$("jm-refresh");if(b.disabled)return;b.disabled=true;set("jm-status","確認中…");try{const d=await request("kind=quote&symbol="+s);if(!checkQuote(d,s))throw Error("invalid");quote=d;renderQuote()}catch{renderQuote(true)}finally{b.disabled=false}});
$("jm-calc").addEventListener("submit",e=>{e.preventDefault();calc()});$("jm-calc").addEventListener("input",calc);
const svg=$("jm-chart"),node=(tag,attrs,t)=>{const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(t!=null)e.textContent=t;return e};
function draw(d){svg.replaceChildren();svg.setAttribute("hidden","");if(!d)return;
 const w=Math.max(260,Math.min(900,svg.parentElement.clientWidth||600)),h=260,l=66,r=w-12,top=16,bottom=h-30,values=d.points.map(p=>p.price),min=Math.min(...values),max=Math.max(...values),pad=(max-min||max*.1)*.08,lo=Math.max(0,min-pad),hi=max+pad,first=Date.parse(d.points[0].date),last=Date.parse(d.points.at(-1).date),x=p=>l+(last===first?.5:(Date.parse(p.date)-first)/(last-first))*(r-l),y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
 svg.setAttribute("viewBox","0 0 "+w+" "+h);for(let i=0;i<5;i++){const v=lo+(hi-lo)*i/4,yy=y(v);svg.append(node("line",{x1:l,x2:r,y1:yy,y2:yy,stroke:"#d5e0e9"}),node("text",{x:l-5,y:yy+4,"font-size":10,"text-anchor":"end",fill:"#40576d"},v.toLocaleString("ja-JP",{maximumFractionDigits:2})))}
 let path="",prev=null;for(const p of d.points){path+=(!prev||(Date.parse(p.date)-Date.parse(prev.date))/DAY>(d.days<=370?14:45)?"M":"L")+x(p).toFixed(2)+" "+y(p.price).toFixed(2)+" ";prev=p}svg.append(node("path",{d:path,fill:"none",stroke:"#264d72","stroke-width":2.3}));
 if(d.points.length===1)svg.append(node("circle",{cx:x(d.points[0]),cy:y(d.points[0].price),r:3,fill:"#264d72"}));
 svg.append(node("text",{x:l,y:h-8,"font-size":10,fill:"#40576d"},d.period.actualFrom),node("text",{x:r,y:h-8,"font-size":10,"text-anchor":"end",fill:"#40576d"},d.period.actualTo));svg.setAttribute("aria-label",d.unit+" "+d.period.actualFrom+"〜"+d.period.actualTo);svg.removeAttribute("hidden")
}
let current=null;const pct=n=>n.toFixed(2)+"%";
$("jm-history").addEventListener("change",()=>{
 current=null;
 draw(null);
 svg.removeAttribute("aria-label");
 for(const id of ["jm-return","jm-mdd","jm-recovery","jm-range"])set(id,"—");
 set("jm-chart-status","条件を変更しました。「チャート表示」を押してください。");
});
$("jm-history").addEventListener("submit",async e=>{e.preventDefault();const button=$("jm-history").querySelector("button");if(button.disabled)return;button.disabled=true;const c=$("jm-currency").value,days=Number($("jm-days").value);for(const id of ["jm-currency","jm-days"])$(id).disabled=true;current=null;draw(null);for(const id of ["jm-return","jm-mdd","jm-recovery","jm-range"])set(id,"—");set("jm-chart-status","取得中…");try{const d=checkHistory(await request("kind=history&symbol="+s+"&currency="+c+"&days="+days),s,c,days);if(!d)throw Error("invalid");current=d;draw(d);set("jm-chart-status",d.period.complete?"観測期間の統計":"指定期間（"+d.period.requestedFrom+"〜"+d.period.requestedTo+"）の一部のみ表示・期間統計なし");set("jm-range",d.period.actualFrom+"〜"+d.period.actualTo+" ・"+d.period.observations+"観測日 ・"+d.unit+(d.period.actualTo<d.period.requestedTo?" ・対象終了日 "+d.period.requestedTo+" UTC より"+d.period.endGapDays+"日手前まで。比較ページと観測日が異なる場合があります。":""));if(d.stats){set("jm-return",pct(d.stats.returnPct));set("jm-mdd",pct(d.stats.mddPct));set("jm-recovery",d.stats.mddPct===0?"下落なし":d.stats.recoveryDate?d.stats.recoveryDays+"日":"未回復")}}catch{set("jm-chart-status","データを取得できません。短い期間で再度お試しください。")}finally{button.disabled=false;for(const id of ["jm-currency","jm-days"])$(id).disabled=false}});
window.addEventListener("resize",()=>{if(current)draw(current)});renderQuote();
})();