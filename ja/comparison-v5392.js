(function(){
"use strict";
const METALS=["XAG","XAU","XPT","XPD"],NAMES={XAG:"銀",XAU:"金",XPT:"プラチナ",XPD:"パラジウム"},COLORS={XAG:"#526b8d",XAU:"#9b7223",XPT:"#755b99",XPD:"#267d69"},DASH={XAG:"",XAU:"",XPT:"6 3",XPD:"3 3"},DAY=86400000;
const $=id=>document.getElementById(id),pos=n=>Number.isFinite(n)&&n>0,date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;
const percent=n=>(n>0?"+":"")+n.toFixed(2)+"%",money=(n,c)=>c==="JPY"?Math.round(n).toLocaleString("ja-JP")+"円":"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
function validate(d,c,days){
 if(d?.version!=="jp5392"||d.currency!==c||d.days!==days||!["complete","partial","unavailable"].includes(d.state)||!date(d.requestedFrom)||!date(d.requestedTo)||(Date.parse(d.requestedTo)-Date.parse(d.requestedFrom))/DAY+1!==days||!Array.isArray(d.statuses)||d.statuses.length!==4||!METALS.every(s=>d.statuses.filter(x=>x.symbol===s).length===1))throw Error("invalid comparison");
 if(d.state==="unavailable"){if(d.ranking!==null||d.points?.length||d.assets?.length)throw Error("invalid unavailable");return d}
 if(c==="JPY"&&(!d.fxAvailable||!Number.isFinite(Date.parse(d.fxFetchedAt))||Date.now()-Date.parse(d.fxFetchedAt)>7*DAY||Date.parse(d.fxFetchedAt)>Date.now()+600000))throw Error("invalid FX");
 const p=d.period;
 if(!date(p?.actualFrom)||!date(p.actualTo)||p.actualFrom<d.requestedFrom||p.actualTo>d.requestedTo||!Number.isInteger(p.observations)||p.observations<2||!Array.isArray(d.points)||d.points.length<2||d.points.length>400||d.points.length>p.observations||!Array.isArray(d.assets)||d.assets.length!==4)throw Error("invalid period");
 let prev="";for(const r of d.points){if(!date(r.date)||r.date<=prev||r.date<p.actualFrom||r.date>p.actualTo||!METALS.every(s=>pos(r.values?.[s])))throw Error("invalid point");prev=r.date}
 if(d.points[0].date!==p.actualFrom||d.points.at(-1).date!==p.actualTo||!METALS.every(s=>Math.abs(d.points[0].values[s]-100)<1e-7)||!METALS.every(s=>d.assets.filter(x=>x.symbol===s).length===1))throw Error("invalid alignment");
 if(d.state==="partial"){if(p.complete||d.ranking!==null||d.assets.some(a=>a.stats!==null))throw Error("invalid partial");return d}
 if(!p.complete||p.observations<Math.max(2,Math.ceil(days*.55))||!Number.isFinite(p.startGapDays)||p.startGapDays<0||p.startGapDays>7||!Number.isFinite(p.endGapDays)||p.endGapDays<0||p.endGapDays>7||!Number.isFinite(p.maxGapDays)||p.maxGapDays>14||p.maxGapDays<1||(Date.parse(p.actualTo)-Date.parse(p.actualFrom))/DAY<days-15||!Array.isArray(d.ranking)||d.ranking.length!==4||new Set(d.ranking).size!==4||!d.ranking.every(s=>METALS.includes(s)))throw Error("invalid complete");
 for(const a of d.assets){const s=a.stats;if(!s||!Number.isFinite(s.returnPct)||s.returnPct<=-100||Math.abs(s.returnPct-(d.points.at(-1).values[a.symbol]-100))>1e-6||!Number.isFinite(s.mddPct)||s.mddPct>0||s.mddPct<=-100||!date(s.peakDate)||!date(s.troughDate)||s.peakDate>s.troughDate||s.peakDate<p.actualFrom||s.troughDate>p.actualTo)throw Error("invalid stats");if(s.recoveryDate!==null&&(!date(s.recoveryDate)||s.recoveryDate<=s.troughDate||s.recoveryDate>p.actualTo||s.recoveryDays!==(Date.parse(s.recoveryDate)-Date.parse(s.troughDate))/DAY))throw Error("invalid recovery")}
 const map=new Map(d.assets.map(a=>[a.symbol,a.stats.returnPct]));if(d.ranking.some((s,i)=>i>0&&map.get(s)>map.get(d.ranking[i-1])))throw Error("invalid rank");return d;
}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
function cards(d,c){const target=$("mc-cards"),base=c==="JPY"?1000000:1000;target.replaceChildren();if(!d?.ranking){$("mc-basis").textContent="全期間の検証後に評価額を表示します。";return}$("mc-basis").textContent=(c==="JPY"?"各金属に100万円":"各金属に1,000米ドル")+"・最初の共通観測日を基準・価格変化のみ";
 for(const symbol of d?.ranking||METALS){const s=d?.assets?.find(a=>a.symbol===symbol)?.stats,card=el("article",null,"mc-card mc-"+symbol),rank=s?1+d.assets.filter(a=>a.stats.returnPct>s.returnPct).length:null;card.append(el("h3",(rank===null?"":rank+"位・")+NAMES[symbol]),el("p",s?money(base*(1+s.returnPct/100),c):"—","mc-value"));const dl=el("dl");for(const [label,value] of [["価格騰落率",s?percent(s.returnPct):"—"],["最大下落率",s?percent(s.mddPct):"—"],["安値から高値回復",s?(s.mddPct===0?"下落なし":s.recoveryDate?s.recoveryDays+"日":"期間内に未回復"):"—"]]){const r=el("div");r.append(el("dt",label),el("dd",value));dl.append(r)}card.append(dl);target.append(card)}}
const svgEl=(tag,attrs,text)=>{const e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!=null)e.textContent=text;return e};
function draw(d){const svg=$("mc-chart"),empty=$("mc-empty");svg.replaceChildren();svg.hidden=true;svg.setAttribute("hidden","");empty.hidden=false;if(!d?.points?.length){empty.textContent="共通観測日のデータが不足しているため、チャートを表示できません。";return}
 const w=Math.max(260,Math.min(1050,svg.parentElement.clientWidth||700)),h=w<500?235:315,left=52,right=w-18,top=18,bottom=h-33,vals=d.points.flatMap(r=>METALS.map(s=>r.values[s])),min=Math.min(100,...vals),max=Math.max(100,...vals),pad=(max-min||10)*.07,lo=Math.max(0,min-pad),hi=max+pad,first=Date.parse(d.points[0].date),last=Date.parse(d.points.at(-1).date),x=r=>left+(Date.parse(r.date)-first)/(last-first)*(right-left),y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
 svg.setAttribute("viewBox","0 0 "+w+" "+h);
 for(let i=0;i<5;i++){const v=lo+(hi-lo)*i/4,yy=y(v);svg.append(svgEl("line",{x1:left,y1:yy,x2:right,y2:yy,stroke:"#dce1e5"}),svgEl("text",{x:left-6,y:yy+4,"text-anchor":"end","font-size":11,fill:"#555b64"},Math.round(v)))}
 svg.append(svgEl("line",{x1:left,x2:right,y1:y(100),y2:y(100),stroke:"#9299a0","stroke-dasharray":"3 4"}));
 for(const s of METALS){let path="",prev=null;for(const r of d.points){const split=!prev||(Date.parse(r.date)-Date.parse(prev.date))/DAY>(d.days<=370?14:45);path+=(split?"M":"L")+x(r).toFixed(2)+" "+y(r.values[s]).toFixed(2)+" ";prev=r}svg.append(svgEl("path",{d:path,fill:"none",stroke:COLORS[s],"stroke-width":2.5,"stroke-linejoin":"round","stroke-linecap":"round","stroke-dasharray":DASH[s]}))}
 svg.append(svgEl("text",{x:left,y:h-9,"font-size":11,fill:"#555b64"},d.period.actualFrom),svgEl("text",{x:right,y:h-9,"text-anchor":"end","font-size":11,fill:"#555b64"},d.period.actualTo));svg.setAttribute("aria-label","銀・金・プラチナ・パラジウムの価格指数。最初の共通観測日を100とする。"+d.period.actualFrom+"から"+d.period.actualTo+"まで");svg.removeAttribute("hidden");svg.hidden=false;empty.hidden=true;}
let active=null,current=null;
// At most twelve combinations, confined to this page. Never reuse across UTC days.
const recentResults=new Map();
function show(d,c){if(d.state==="complete")$("mc-initial").hidden=true;current=d;cards(d,c);draw(d);const p=d.period;$("mc-period-note").textContent=p?"表示期間："+p.actualFrom+" ~ "+p.actualTo+" · 共通の日次観測 "+p.observations.toLocaleString("ja-JP")+"日・"+(d.days<=370?"日次":"月内最後の観測値")+"・初期値100":"";$("mc-state").textContent=d.state==="complete"?"共通期間の比較完了・過去の価格変化に基づく":d.state==="partial"?"指定期間（"+d.requestedFrom+"〜"+d.requestedTo+"）の一部のみ表示。4金属の共通データが不足しているため、順位・評価額・期間統計は表示しません。":"4金属または為替のデータが不足しています。時間をおいて再度お試しください。";if(d.state==="partial"&&p){
  const later=d.statuses.filter(s=>s.available&&date(s.actualFrom)&&s.actualFrom>d.requestedFrom&&s.actualFrom===p.actualFrom);
  if(later.length)$("mc-state").textContent+=" "+later.map(s=>NAMES[s.symbol]).join("・")+"の価格データは"+p.actualFrom+"からです。";
 }
 if(d.fxSaved||d.statuses.some(s=>s.saved))$("mc-state").textContent+=" 一部に保存データを使用しています。";
 if(p&&p.actualTo!==d.requestedTo)$("mc-period-note").textContent+=" · 対象終了日 "+d.requestedTo+" UTC · "+Math.round((Date.parse(d.requestedTo)-Date.parse(p.actualTo))/DAY)+"日差。個別チャートと比較する際は観測日を合わせてください。";
 const source=$("mc-source-status");source.replaceChildren();for(const s of d.statuses)source.append(el("p",NAMES[s.symbol]+" · "+(s.available?s.actualFrom+" ~ "+s.actualTo+" / "+s.observations+"価格観測日"+(s.saved?"（保存値）":""):"データ未確認")));if(c==="JPY")source.append(el("p","為替・"+(d.fxAvailable?"保存データ確認":"データ未確認")));}
async function load(event){event.preventDefault();if(active)return;const form=$("mc-form"),c=form.querySelector('input[name="currency"]:checked').value,days=Number($("mc-days").value),controller=new AbortController();active=controller;const timer=setTimeout(()=>controller.abort(),75000),button=$("mc-load");button.disabled=true;if(event.isTrusted && !automatic)for(const input of form.querySelectorAll("input,select"))input.disabled=true;current=null;cards(null,c);draw(null);$("mc-empty").textContent="価格データを確認しています。";$("mc-state").textContent="4金属の共通観測日を確認しています。";$("mc-period-note").textContent="";$("mc-source-status").replaceChildren();
 try{
  const key=c+":"+days,hit=recentResults.get(key),now=Date.now();
  if(hit&&now>=hit.at&&now-hit.at<60000&&hit.data.requestedTo===new Date(now-DAY).toISOString().slice(0,10)){
   show(validate(hit.data,c,days),c);
   return;
  }
  const r=await fetch("/api/jp-comparison-v5392?currency="+c+"&days="+days,{cache:"no-store",signal:controller.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("http");const data=validate(await r.json(),c,days);if(active!==controller)return;
  if(data.state!=="unavailable"&&!data.fxSaved&&data.statuses.every(s=>!s.saved&&Number.isFinite(Date.parse(s.fetchedAt))&&Date.now()-Date.parse(s.fetchedAt)<7*DAY-60000)&&
   (c==="USD"||Date.now()-Date.parse(data.fxFetchedAt)<7*DAY-60000))recentResults.set(key,{data,at:Date.now()});
  show(data,c)}catch{if(active!==controller)return;$("mc-state").textContent="比較データを取得できませんでした。短い期間を選ぶか、再度お試しください。";$("mc-empty").textContent="チャート取得不可";}finally{clearTimeout(timer);if(active!==controller)return;active=null;button.disabled=false;for(const input of form.querySelectorAll("input,select"))input.disabled=false}}
$("mc-form").addEventListener("change",()=>{
 if(active){active.abort();active=null;$("mc-load").disabled=false;}
 current=null;
 cards(null,$("mc-form").querySelector('input[name="currency"]:checked').value);
 draw(null);
 $("mc-chart").removeAttribute("aria-label");
 $("mc-period-note").textContent="";
 $("mc-source-status").replaceChildren();
 $("mc-state").textContent="条件を変更しました。「比較する」を押してください。";
 $("mc-empty").textContent="比較結果はここに表示されます。";
});

$("mc-form").addEventListener("change",()=>{$("mc-initial").hidden=true});
$("mc-form").addEventListener("submit",load);
let automatic=true;
$("mc-form").requestSubmit();
automatic=false;
window.addEventListener("resize",()=>{if(current)draw(current)});
})();