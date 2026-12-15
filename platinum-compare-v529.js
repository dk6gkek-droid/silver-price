/* V52.9 matched-date gold/platinum ratio. On-demand only. */
(function(){
"use strict";
const $=id=>document.getElementById(id),D=86400000,ns="http://www.w3.org/2000/svg";
const num=v=>typeof v==="number"&&Number.isFinite(v),pos=v=>num(v)&&v>0,day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v;
const age=(v,max)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.now()-Date.parse(v)<=max&&Date.parse(v)<=Date.now()+600000;
const eq=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<1e-5;
const pct=v=>(v>0?"+":"")+v.toFixed(2)+"%";
function parse(d,n){
 const p=d?.period,s=d?.stats;
 if(d?.version!=="v529"||d.currency!=="USD"||d.unit!=="troy oz"||d.symbols?.join(",")!=="XAU,XPT"||!age(d.generatedAt,D)||!age(d.dataStatus?.goldFetchedAt,7*D)||!age(d.dataStatus?.platinumFetchedAt,7*D)||!day(p?.requestedFrom)||!day(p.requestedTo)||!day(p.actualFrom)||!day(p.actualTo)||p.actualFrom<p.requestedFrom||p.actualTo>p.requestedTo||p.actualFrom>p.actualTo||p.requestedTo!==new Date(Date.now()-D).toISOString().slice(0,10)||(Date.parse(p.requestedTo)-Date.parse(p.requestedFrom))/D+1!==n||!Number.isInteger(p.observations)||p.observations<1||p.observations>n||typeof p.complete!=="boolean"||!Array.isArray(d.points)||!d.points.length||d.points.length>Math.min(250,p.observations))throw Error("invalid pair");
 let prev="";
 for(const r of d.points){if(!day(r?.date)||r.date<=prev||r.date<p.actualFrom||r.date>p.actualTo||!pos(r.goldUsd)||!pos(r.platinumUsd)||!pos(r.ratioPct)||!eq(r.ratioPct,r.platinumUsd/r.goldUsd*100))throw Error("invalid point");prev=r.date}
 const a=d.points[0],b=d.points.at(-1),l=d.latest;
 if(a.date!==p.actualFrom||b.date!==p.actualTo||l?.date!==b.date||!eq(l.ratioPct,b.ratioPct)||!eq(l.goldUsd,b.goldUsd)||!eq(l.platinumUsd,b.platinumUsd))throw Error("invalid edges");
 const covered=p.complete&&p.observations>=Math.ceil(n*.55)&&(Date.parse(p.actualFrom)-Date.parse(p.requestedFrom))/D<=7&&(Date.parse(p.requestedTo)-Date.parse(p.actualTo))/D<=7&&(Date.parse(p.actualTo)-Date.parse(p.actualFrom))/D>=n-15&&num(p.maxGapDays)&&p.maxGapDays>=1&&p.maxGapDays<=14;
 const valid=covered&&s&&num(s.aboveGoldPct)&&s.aboveGoldPct>=0&&s.aboveGoldPct<=100&&Number.isInteger(s.downCrossings)&&s.downCrossings>=0&&s.downCrossings<p.observations&&(s.downCrossings===0?s.latestDownCrossDate===null:day(s.latestDownCrossDate)&&s.latestDownCrossDate>=p.actualFrom&&s.latestDownCrossDate<=p.actualTo)&&eq(s.goldReturnPct,(b.goldUsd/a.goldUsd-1)*100)&&eq(s.platinumReturnPct,(b.platinumUsd/a.platinumUsd-1)*100);
 return {...d,stats:valid?s:null};
}
function svgEl(name,attrs,t){const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(t!==undefined)e.textContent=t;return e}
function draw(rows){
 const svg=$("pair-chart");svg.replaceChildren();
 const w=Math.max(270,Math.min(1000,Math.round(svg.parentElement.clientWidth||800))),h=w<450?200:250,L=49,R=w-15,T=18,B=h-29;
 const values=rows.map(r=>r.ratioPct),lo=Math.max(0,Math.min(100,...values)*.93),hi=Math.max(100,...values)*1.07,a=Date.parse(rows[0].date),b=Date.parse(rows.at(-1).date);
 const x=r=>a===b?(L+R)/2:L+(Date.parse(r.date)-a)/(b-a)*(R-L),y=v=>B-(v-lo)/(hi-lo)*(B-T);
 svg.setAttribute("viewBox","0 0 "+w+" "+h);
 for(let i=0;i<5;i++){const v=lo+(hi-lo)*i/4;svg.append(svgEl("line",{x1:L,x2:R,y1:y(v),y2:y(v),stroke:"#dce1e4"}),svgEl("text",{x:L-5,y:y(v)+4,"text-anchor":"end","font-size":11,fill:"#535a61"},v.toFixed(0)+"%"))}
 svg.append(svgEl("line",{x1:L,x2:R,y1:y(100),y2:y(100),stroke:"#9a732d","stroke-dasharray":"5 4","stroke-width":2}),svgEl("text",{x:R-3,y:y(100)-5,"text-anchor":"end","font-size":11,fill:"#795b22"},"금 = 백금"));
 let path="",prev=null;
 for(const r of rows){path+=(!prev||(Date.parse(r.date)-Date.parse(prev.date))/D>45?"M":"L")+x(r).toFixed(2)+" "+y(r.ratioPct).toFixed(2)+" ";prev=r}
 svg.append(svgEl("path",{d:path,fill:"none",stroke:"#506c80","stroke-width":2.5,"stroke-linejoin":"round"}));
 if(rows.length===1)svg.append(svgEl("circle",{cx:x(rows[0]),cy:y(rows[0].ratioPct),r:3,fill:"#506c80"}));
 svg.append(svgEl("text",{x:L,y:h-7,"font-size":11,fill:"#535a61"},rows[0].date),svgEl("text",{x:R,y:h-7,"font-size":11,"text-anchor":"end",fill:"#535a61"},rows.length===1?"":rows.at(-1).date));
 svg.setAttribute("aria-label","백금 금 가격 비율 "+rows[0].date+" ~ "+rows.at(-1).date+", 마지막 비율 "+rows.at(-1).ratioPct.toFixed(2)+"%");
 svg.removeAttribute("hidden");$("pair-empty").hidden=true;
}
let days=7305,active=null,last=null;
function reset(message){last=null;$("pair-chart").replaceChildren();$("pair-chart").setAttribute("hidden","");$("pair-empty").hidden=false;$("pair-empty").textContent=message;for(const id of ["pair-latest","pair-above","pair-cross","pair-gold-return","pair-pt-return"])$(id).textContent="—"}
async function load(){
 if(active)active.abort();const ctrl=new AbortController();active=ctrl;const n=days;
 $("pair-load").disabled=true;reset("공통 날짜 데이터를 확인하는 중입니다.");$("pair-state").textContent="조회 중";
 const t=setTimeout(()=>ctrl.abort(),70000);
 try{const res=await fetch("/api/gold-platinum-v529?days="+n,{signal:ctrl.signal,cache:"no-store",headers:{Accept:"application/json"}});if(!res.ok)throw Error("unavailable");const d=parse(await res.json(),n);if(active!==ctrl)return;
 last=d.points;draw(last);$("pair-latest").textContent=d.latest.ratioPct.toFixed(2)+"%";
 if(d.stats){$("pair-above").textContent=d.stats.aboveGoldPct.toFixed(1)+"%";$("pair-cross").textContent=d.stats.latestDownCrossDate||"관측 없음";$("pair-gold-return").textContent=pct(d.stats.goldReturnPct);$("pair-pt-return").textContent=pct(d.stats.platinumReturnPct)}
 $("pair-state").textContent=d.period.actualFrom+" ~ "+d.period.actualTo+" · 공통 관측 "+d.period.observations.toLocaleString("ko-KR")+"일 · 월별 마지막 공통 관측과 최초 관측 표시 · "+(d.stats?"기간 통계 제공":"기간 데이터 부족 또는 검증 실패: 기간 통계 미제공")+(d.dataStatus.gold==="stale"||d.dataStatus.platinum==="stale"?" · 저장 데이터":"");
 }catch{if(active===ctrl){reset("비교 데이터를 확인하지 못했습니다.");$("pair-state").textContent="조회 불가 · 기존 역사적 비교 자료는 계속 읽을 수 있습니다."}}
 finally{clearTimeout(t);if(active===ctrl){active=null;$("pair-load").disabled=false}}
}
$("pair-load").addEventListener("click",load);
for(const b of document.querySelectorAll("[data-pair-days]"))b.addEventListener("click",()=>{days=Number(b.dataset.pairDays);for(const x of document.querySelectorAll("[data-pair-days]"))x.setAttribute("aria-pressed",String(x===b));if(active||last)load()});
window.addEventListener("resize",()=>{if(last)draw(last)});
})();