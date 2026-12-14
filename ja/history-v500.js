/* JP-004: dated JPY history, responsive SVG chart, coverage-gated statistics. */
(function(root){
"use strict";
const DAY=86400000,periods=[30,90,365,1826,3652,7305];
const num=x=>typeof x==="number"&&Number.isFinite(x);
const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const distance=(a,b)=>(Date.parse(b)-Date.parse(a))/DAY;
const yen=n=>new Intl.NumberFormat("ja-JP",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n)+"円";
const pct=n=>(n>0?"+":"")+n.toFixed(2)+"%";
const dates=(a,b)=>a+" ～ "+b;
function validate(d,days,now=Date.now()){
 const p=d?.period,s=d?.stats,x=d?.latestComparison,a=d?.points,expected=days<=370?"daily":"last matched observation per month plus first observation";
 if(!periods.includes(days)||d?.currency!=="JPY"||d.unit!=="per gram"||d.sampling!==expected||!p||!s||!x||!Array.isArray(a)||a.length<2||a.length>400)throw Error("invalid history");
 const t=Date.parse(d.generatedAt);if(!Number.isFinite(t)||t>now+600000||now-t>2*DAY)throw Error("outdated response");
 if(![p.requestedFrom,p.requestedTo,p.actualFrom,p.actualTo,s.peakDate,s.troughDate,x.from,x.to].every(date))throw Error("invalid dates");
 if(distance(p.requestedFrom,p.requestedTo)!==days-1||p.actualFrom<p.requestedFrom||p.actualTo>p.requestedTo||p.actualFrom>=p.actualTo||Date.parse(p.requestedTo)>now||now-Date.parse(p.requestedTo)>4*DAY)throw Error("invalid period");
 if(![p.observations,p.metalObservations,p.missingFx,p.maxGapDays].every(v=>Number.isInteger(v)&&v>=0)||p.observations<a.length||p.metalObservations!==p.observations+p.missingFx||typeof p.complete!=="boolean")throw Error("invalid coverage");
 if(a.some((v,i)=>!date(v.date)||!num(v.perGram)||v.perGram<=0||(i&&v.date<=a[i-1].date))||a[0].date!==p.actualFrom||a.at(-1).date!==p.actualTo||(days<=370&&a.length!==p.observations))throw Error("invalid chart");
 if(![s.observedReturnPct,s.observedMddPct,x.usdChangePct,x.fxChangePct,x.localChangePct].every(num)||s.observedReturnPct<=-100||s.observedMddPct>0||s.observedMddPct< -100||s.peakDate<p.actualFrom||s.troughDate>p.actualTo||s.peakDate>s.troughDate||x.from<p.actualFrom||x.to!==p.actualTo||x.from>=x.to||x.usdChangePct<=-100||x.fxChangePct<=-100||x.localChangePct<=-100)throw Error("invalid statistics");
 const observed=(a.at(-1).perGram/a[0].perGram-1)*100;
 if(Math.abs(observed-s.observedReturnPct)>1e-4)throw Error("inconsistent observed return");
 const compound=((1+x.usdChangePct/100)*(1+x.fxChangePct/100)-1)*100;
 if(Math.abs(compound-x.localChangePct)>1e-5)throw Error("invalid FX analysis");
 const complete=p.complete&&distance(p.requestedFrom,p.actualFrom)<=7&&distance(p.actualTo,p.requestedTo)<=7&&distance(p.actualFrom,p.actualTo)>=days-15&&p.observations>=Math.max(2,Math.floor(days*.55))&&p.maxGapDays<=14;
 if(complete&&(!num(s.periodReturnPct)||!num(s.periodMddPct)||Math.abs(s.periodReturnPct-s.observedReturnPct)>1e-8||Math.abs(s.periodMddPct-s.observedMddPct)>1e-8))throw Error("invalid period statistics");
 return {data:d,complete};
}
function explanation(x){
 const m=x.usdChangePct,f=x.fxChangePct,l=x.localChangePct;
 if(m<0&&f>0&&l>0)return "ドル建て銀価格は下落しましたが、円安の影響が上回り、円建ての参考価格は上昇しました。";
 if(m>0&&f<0&&l<0)return "ドル建て銀価格は上昇しましたが、円高の影響が上回り、円建ての参考価格は下落しました。";
 if(m>0&&f>0)return "ドル建て銀価格の上昇と円安が重なり、円建ての参考価格を押し上げました。";
 if(m<0&&f<0)return "ドル建て銀価格の下落と円高が重なり、円建ての参考価格を押し下げました。";
 return "ドル建て銀価格とドル円参考レートの両方の変動を掛け合わせた結果です。";
}
function chartModel(points,width=720,monthly=false){
 const w=Math.max(280,Math.min(900,width)),h=w<440?240:300,L=w<440?57:72,R=16,T=18,B=39;
 const min=Math.min(...points.map(p=>p.perGram)),max=Math.max(...points.map(p=>p.perGram)),pad=Math.max((max-min)*.12,max*.015,.001);
 const lo=Math.max(0,min-pad),hi=max+pad,start=Date.parse(points[0].date),end=Date.parse(points.at(-1).date);
 const X=p=>L+(Date.parse(p.date)-start)/(end-start)*(w-L-R),Y=v=>T+(hi-v)/(hi-lo)*(h-T-B);
 const paths=[];let segment=[];
 points.forEach((p,i)=>{if(i&&distance(points[i-1].date,p.date)>(monthly?62:14)){paths.push(segment);segment=[]}segment.push({x:X(p),y:Y(p.perGram),date:p.date,value:p.perGram})});
 if(segment.length)paths.push(segment);
 const ticks=Array.from({length:5},(_,i)=>{const v=lo+(hi-lo)*i/4;return {y:Y(v),value:v}});
 const count=w<440?3:5;
 const xticks=Array.from({length:count},(_,i)=>{const t=start+(end-start)*i/(count-1);return {x:L+(w-L-R)*i/(count-1),date:new Date(t).toISOString().slice(0,10)}});
 return {w,h,L,R,T,B,paths,ticks,xticks,min,max};
}
root.STJapanHistory={validate,explanation,chartModel};
if(typeof document==="undefined")return;
const $=id=>document.getElementById(id),put=(id,v)=>{$(id).textContent=v};
const svgNS="http://www.w3.org/2000/svg";
function el(tag,attrs,text){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!=null)e.textContent=text;return e}
let displayed=null,active=365,serial=0,controller=null;
const memo=new Map();
function draw(d){
 const svg=$("jpHistoryChart"),width=Math.round(svg.parentElement.clientWidth)||720,m=chartModel(d.points,width,d.sampling!=="daily");
 svg.setAttribute("viewBox","0 0 "+m.w+" "+m.h);
 // Keep title and desc nodes stable for assistive technology.
 for(const node of Array.from(svg.children))if(!["title","desc"].includes(node.localName))node.remove();
 put("jpChartDesc",dates(d.period.actualFrom,d.period.actualTo)+"。表示点の最小値 "+yen(m.min)+"、最大値 "+yen(m.max)+"。");
 const g=el("g",{});
 for(const t of m.ticks){
  g.append(el("line",{x1:m.L,x2:m.w-m.R,y1:t.y,y2:t.y,stroke:"#dce4ed","stroke-width":1}));
  g.append(el("text",{x:m.L-7,y:t.y+4,"text-anchor":"end",fill:"#526477","font-size":11},new Intl.NumberFormat("ja-JP",{maximumFractionDigits:m.max-m.min<10?2:0}).format(t.value)));
 }
 g.append(el("text",{x:m.L,y:11,fill:"#526477","font-size":11},"円/g"));
 m.xticks.forEach((t,i)=>g.append(el("text",{x:t.x,y:m.h-15,"text-anchor":i===0?"start":i===m.xticks.length-1?"end":"middle",fill:"#526477","font-size":10},t.date)));
 for(const seg of m.paths){
  if(seg.length>1)g.append(el("path",{d:seg.map((p,i)=>(i?"L":"M")+p.x.toFixed(2)+" "+p.y.toFixed(2)).join(" "),fill:"none",stroke:"#375f82","stroke-width":2,"stroke-linejoin":"round","stroke-linecap":"round"}));
  else g.append(el("circle",{cx:seg[0].x,cy:seg[0].y,r:2.5,fill:"#375f82"}));
 }
 const last=m.paths.at(-1).at(-1);
 g.append(el("circle",{cx:last.x,cy:last.y,r:3.5,fill:"#375f82",stroke:"#fff","stroke-width":1}));
 svg.append(g);
}
function freshness(d){
 const a=d.dataStatus||{},parts=[];
 if(typeof a.metalFetchedAt==="string"&&Number.isFinite(Date.parse(a.metalFetchedAt)))parts.push("銀原資料の取得日 "+a.metalFetchedAt.slice(0,10)+"（UTC）");
 if(typeof a.fxFetchedAt==="string"&&Number.isFinite(Date.parse(a.fxFetchedAt)))parts.push("為替原資料の取得日 "+a.fxFetchedAt.slice(0,10)+"（UTC）");
 if(a.metal==="stale"||a.fx==="stale")parts.push("保存資料を使用");
 if(Date.now()-Date.parse(d.period.actualTo)>7*DAY)parts.push("最新の観測日が7日以上前です");
 return parts.join(" ／ ")||"原資料の取得時刻は確認できません。";
}
function render(result){
 const d=result.data,p=d.period,s=d.stats,x=d.latestComparison;
 put("jpHistoryStatus",result.complete?"期間のカバー条件を満たした観測資料です。":"指定期間の資料が不足しています。取得できた範囲のみ表示します。");
 $("jpHistoryStatus").dataset.state=result.complete?"ok":"partial";
 put("jpHistoryRange","実際の観測期間（UTC）："+dates(p.actualFrom,p.actualTo));
 put("jpHistoryReturn",result.complete?pct(s.periodReturnPct):"資料不足");
 put("jpHistoryMdd",result.complete?pct(s.periodMddPct):"資料不足");
 put("jpHistoryCoverage","一致した観測日 "+p.observations.toLocaleString("ja-JP")+"件 ／ 為替未取得で除外 "+p.missingFx.toLocaleString("ja-JP")+"件 ／ 最大観測間隔 "+p.maxGapDays+"日");
 put("jpHistoryDrawdown",result.complete&&s.periodMddPct<0?"最大下落の観測日：高値 "+s.peakDate+" → 安値 "+s.troughDate:result.complete?"一致した観測値で算出した下落率です。":"指定期間の変化率・最大下落率は算出対象外です。");
 put("jpHistorySample",d.sampling==="daily"?"日次の一致観測値。14日を超える観測間隔は線をつなぎません。":"月ごとの最終一致観測値と期間の最初の観測値。62日を超える間隔は線をつなぎません。変化率・MDDは日次観測値で算出するため、チャートに最大下落が現れない場合があります。");
 put("jpHistoryFreshness",freshness(d));
 const rows=$("jpHistoryRows");rows.replaceChildren();
 for(const v of d.points.slice(-8).reverse()){const tr=document.createElement("tr"),a=document.createElement("td"),b=document.createElement("td");a.textContent=v.date;b.textContent=yen(v.perGram);tr.append(a,b);rows.append(tr)}
 $("jpHistoryBody").hidden=false;draw(d);displayed=d;
 const stale=d.dataStatus?.metal==="stale"||d.dataStatus?.fx==="stale"||Date.now()-Date.parse(p.actualTo)>7*DAY;
 put("jpFxStatus",stale?"保存資料または以前の観測値による比較":"取得資料による直近の比較");
 put("jpFxRange","比較した観測日（UTC）："+dates(x.from,x.to));
 put("jpFxMetal",pct(x.usdChangePct));put("jpFxRate",pct(x.fxChangePct));put("jpFxLocal",pct(x.localChangePct));put("jpFxExplain",explanation(x));
 $("jpFxBody").hidden=false;$("jpHistoryRetry").hidden=true;
}
function loading(){displayed=null;$("jpHistoryBody").hidden=true;$("jpFxBody").hidden=true;$("jpHistoryRetry").hidden=true;put("jpHistoryStatus","過去の価格データを取得中です。");$("jpHistoryStatus").dataset.state="loading";put("jpFxStatus","同じ日付の観測値を確認中です。")}
function failed(){displayed=null;$("jpHistoryBody").hidden=true;$("jpFxBody").hidden=true;$("jpHistoryRetry").hidden=false;put("jpHistoryStatus","過去の価格データを取得できません。時間をおいて再取得してください。");$("jpHistoryStatus").dataset.state="error";put("jpFxStatus","有効な比較データがありません。")}
async function load(days,force=false){
 if(!periods.includes(days))return;active=days;const token=++serial;if(controller)controller.abort();controller=new AbortController();const signal=controller.signal;
 for(const b of document.querySelectorAll("[data-history-days]"))b.setAttribute("aria-pressed",String(Number(b.dataset.historyDays)===days));
 loading();
 const saved=memo.get(days);
 if(!force&&saved&&Date.now()-saved.at<300000){try{render(validate(saved.data,days));return}catch{memo.delete(days)}}
 const timer=setTimeout(()=>controller?.signal===signal&&controller.abort(),35000);
 try{const r=await fetch("/api/market-history?currency=JPY&days="+days,{signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error();const d=await r.json();if(token!==serial)return;const result=validate(d,days);render(result);memo.set(days,{data:d,at:Date.now()})}
 catch{if(token===serial)failed()}
 finally{clearTimeout(timer)}
}
function start(){
 for(const b of document.querySelectorAll("[data-history-days]"))b.addEventListener("click",()=>load(Number(b.dataset.historyDays)));
 $("jpHistoryRetry").addEventListener("click",()=>load(active,true));
 if(typeof ResizeObserver!=="undefined"){const observer=new ResizeObserver(()=>{if(displayed)draw(displayed)});observer.observe($("jpHistoryChart").parentElement)}else root.addEventListener("resize",()=>{if(displayed)draw(displayed)});
 load(365);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})(window);
