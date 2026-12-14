(()=>{"use strict";
const $=id=>document.getElementById(id),DAY=86400000,positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0,near=(a,b,t=1e-5)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const valid=(d,days)=>{
 if(!d||d.version!=="v504"||d.currency!=="JPY"||d.unit!=="per gram"||!Array.isArray(d.points)||d.points.length<2||d.points.length>250)return false;
 const p=d.period,a=d.points,first=a[0],last=a.at(-1),r=d.ratio,c=d.coverage,now=Date.now(),generated=Date.parse(d.generatedAt);
 if(!p||!r||!c||!Number.isFinite(generated)||generated>now+600000||now-generated>2*DAY)return false;
 if(![p.requestedFrom,p.requestedTo,p.actualFrom,p.actualTo].every(validDate)||Math.round((Date.parse(p.requestedTo)-Date.parse(p.requestedFrom))/DAY)+1!==days||p.actualFrom!==first.date||p.actualTo!==last.date||p.actualFrom<p.requestedFrom||p.actualTo>p.requestedTo||p.actualFrom>=p.actualTo||Date.parse(p.requestedTo)>now||now-Date.parse(p.requestedTo)>4*DAY||typeof p.complete!=="boolean")return false;
 if(![c.goldDays,c.silverDays,c.matchedDays,c.missingGold,c.missingFx,p.observations,p.maxGapDays].every(x=>Number.isInteger(x)&&x>=0)||c.matchedDays!==p.observations||c.matchedDays<a.length||c.matchedDays>Math.min(c.goldDays,c.silverDays)||p.observations>days||c.missingGold>c.silverDays||c.missingFx>c.silverDays||c.silverDays>days||c.goldDays>days||p.maxGapDays<1||p.observations>(Date.parse(p.actualTo)-Date.parse(p.actualFrom))/DAY+1||c.silverDays-c.matchedDays<Math.max(c.missingGold,c.missingFx)||c.silverDays-c.matchedDays>c.missingGold+c.missingFx)return false;
 const complete=(Date.parse(first.date)-Date.parse(p.requestedFrom))/DAY<=7&&(Date.parse(p.requestedTo)-Date.parse(last.date))/DAY<=7&&(Date.parse(last.date)-Date.parse(first.date))/DAY>=days-15&&p.observations>=Math.max(2,Math.floor(days*.55))&&p.maxGapDays<=14;
 if(complete!==p.complete)return false;
 for(let i=0;i<a.length;i++){const q=a[i];if(!validDate(q.date)||(i&&q.date<=a[i-1].date)||![q.goldJpy,q.silverJpy,q.goldIndex,q.silverIndex,q.ratio].every(positive)||!near(q.goldIndex,q.goldJpy/first.goldJpy*100)||!near(q.silverIndex,q.silverJpy/first.silverJpy*100)||!near(q.ratio,q.goldJpy/q.silverJpy))return false}
 for(const [k,v] of [["gold","goldIndex"],["silver","silverIndex"]]){const s=d[k];if(!s||!near(s.observedReturnPct,last[v]-100)||!Number.isFinite(s.observedMddPct)||s.observedMddPct>0||s.observedMddPct<=-100||!validDate(s.peakDate)||!validDate(s.troughDate)||s.peakDate<first.date||s.troughDate>last.date||s.peakDate>s.troughDate)return false;if(complete?(!near(s.periodReturnPct,s.observedReturnPct)||!near(s.periodMddPct,s.observedMddPct)):(s.periodReturnPct!==null||s.periodMddPct!==null))return false;let peak=100,mdd=0;for(const q of a){peak=Math.max(peak,q[v]);mdd=Math.min(mdd,(q[v]/peak-1)*100)}if(s.observedMddPct>mdd+1e-5)return false}
 return r.date===last.date&&near(r.latest,last.ratio)&&[r.min,r.max].every(positive)&&r.min<=r.max&&a.every(q=>q.ratio>=r.min-1e-6&&q.ratio<=r.max+1e-6);
};
const svg=(tag,attrs={},txt)=>{const el=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(txt!==undefined)el.textContent=txt;return el};
function chart(id,points,keys,colors){
 const root=$(id);root.replaceChildren();const width=Math.min(640,Math.max(240,Math.round(root.clientWidth||640))),left=width<400?54:68,right=width-12,top=18,bottom=220,t0=Date.parse(points[0].date),t1=Date.parse(points.at(-1).date);root.setAttribute("viewBox",`0 0 ${width} 260`);
 const values=points.flatMap(p=>keys.map(k=>p[k])),lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.08,hi*.015),min=Math.max(0,lo-pad),max=hi+pad;
 const x=p=>left+(Date.parse(p.date)-t0)/(t1-t0)*(right-left),y=v=>bottom-(v-min)/(max-min)*(bottom-top);
 for(let i=0;i<5;i++){const v=min+(max-min)*i/4,yy=y(v);root.append(svg("line",{x1:left,x2:right,y1:yy,y2:yy,stroke:"#dfe5ec"}),svg("text",{x:left-8,y:yy+4,"text-anchor":"end","font-size":12,fill:"#40566f"},v.toLocaleString("ja-JP",{maximumFractionDigits:1})))}
 for(const [i,k] of keys.entries()){let d="";points.forEach((p,j)=>{d+=(j===0||Date.parse(p.date)-Date.parse(points[j-1].date)>62*DAY?"M":"L")+x(p).toFixed(2)+" "+y(p[k]).toFixed(2)+" "});root.append(svg("path",{d,fill:"none",stroke:colors[i],"stroke-width":2.5,...(keys.length>1&&i===1?{"stroke-dasharray":"6 4"}:{}),"stroke-linejoin":"round","stroke-linecap":"round"}));const p=points.at(-1);root.append(svg("circle",{cx:x(p),cy:y(p[k]),r:3.5,fill:colors[i]}))}
 root.append(svg("text",{x:left,y:244,"font-size":12,fill:"#40566f"},points[0].date),svg("text",{x:right,y:244,"text-anchor":"end","font-size":12,fill:"#40566f"},points.at(-1).date));
}
const number=n=>n.toLocaleString("ja-JP",{minimumFractionDigits:2,maximumFractionDigits:2}),pct=n=>n===null?"期間不足":(n>0?"+":"")+number(n)+"%";
function render(d){
 const p=d.period,c=d.coverage;
 $("cmpRange").textContent=p.actualFrom+" ～ "+p.actualTo+"（UTC）"+(p.complete?"":" · 指定期間のデータ不足");
 for(const [prefix,k] of [["Gold","gold"],["Silver","silver"]]){$("cmp"+prefix+"Return").textContent=pct(d[k].periodReturnPct);$("cmp"+prefix+"Mdd").textContent=pct(d[k].periodMddPct)}
 $("cmpCoverage").textContent="一致した観測日 "+c.matchedDays.toLocaleString("ja-JP")+"日 / 銀 "+c.silverDays.toLocaleString("ja-JP")+"日。金の欠損 "+c.missingGold+"日、為替の欠損 "+c.missingFx+"日（重複あり）。";
 const old=(Date.now()-Date.parse(p.actualTo))/DAY>8;
 const stale=Object.values(d.dataStatus||{}).includes("stale");
 $("cmpFreshness").textContent="最終観測日 "+p.actualTo+"（UTC）。"+(old?"最新の観測日から7日以上経過しています。":"")+(stale?"保存されたデータを含みます。":"")+" 月ごとの最終一致観測値を表示。";
 $("cmpRatioLatest").textContent=number(d.ratio.latest);$("cmpRatioDate").textContent=d.ratio.date+"（UTC）";$("cmpRatioRange").textContent=number(d.ratio.min)+" ～ "+number(d.ratio.max);
 visibleData=d;$("cmpBody").hidden=false;$("cmpRatioBody").hidden=false;chart("cmpChart",d.points,["goldIndex","silverIndex"],["#936615","#315f89"]);chart("cmpRatioChart",d.points,["ratio"],["#315f89"]);$("cmpStatus").textContent=p.complete?"比較データを表示しています。":"指定期間を満たさないため、観測範囲のみ表示しています。";
}
let seq=0,ctrl=null,selected=7305,visibleData=null;const memo=new Map();
async function load(days,force=false){
 selected=days;const serial=++seq;ctrl?.abort();const requestCtrl=new AbortController();ctrl=requestCtrl;
 for(const b of document.querySelectorAll("[data-compare-days]"))b.setAttribute("aria-pressed",String(Number(b.dataset.compareDays)===days));
 visibleData=null;$("cmpBody").hidden=true;$("cmpRatioBody").hidden=true;$("cmpRetry").hidden=true;$("cmpStatus").textContent="データを確認中です。";
 const cached=memo.get(days),timer=setTimeout(()=>requestCtrl.abort(),40000);
 try{let d;if(!force&&cached&&Date.now()-cached.t<300000)d=cached.d;else{const res=await fetch("/api/gold-silver-jpy?days="+days,{signal:requestCtrl.signal,cache:force?"reload":"default"});if(!res.ok)throw Error("HTTP "+res.status);d=await res.json()}
 if(serial!==seq)return;if(!valid(d,days))throw Error("invalid data");memo.set(days,{d,t:Date.now()});render(d)
 }catch(e){if(serial!==seq)return;$("cmpBody").hidden=true;$("cmpRatioBody").hidden=true;$("cmpStatus").textContent="比較データを取得できませんでした。しばらくしてから再取得してください。";$("cmpRetry").hidden=false}finally{clearTimeout(timer)}
}
window.STJapanCompare={valid};
window.addEventListener("resize",()=>{if(visibleData&&!$("cmpBody").hidden){chart("cmpChart",visibleData.points,["goldIndex","silverIndex"],["#936615","#315f89"]);chart("cmpRatioChart",visibleData.points,["ratio"],["#315f89"])}});
if($("cmpStatus")){for(const b of document.querySelectorAll("[data-compare-days]"))b.addEventListener("click",()=>load(Number(b.dataset.compareDays)));$("cmpRetry").addEventListener("click",()=>load(selected,true));load(selected)}
})();