const API={current:"/api/current?v=547",history:"/api/home-history-v5510",longterm:"/api/longterm?v=547",premium:"/api/premium?v=547"};
const state={xag:null,fx:null,quote:null,historyRaw:null,historyStale:false,estimate:null,historyModel:null,historyModule:null,longterm:null}; const OZ=31.1034768;
const $=id=>document.getElementById(id); const won=n=>Number.isFinite(n)?Math.round(n).toLocaleString("ko-KR")+"원":"—";
const pct=n=>Number.isFinite(n)?`${n>=0?"+":""}${n.toFixed(2)}%`:"—";
function cls(n){return Number.isFinite(n)?(n>=0?"up":"down"):""}
function pg(){return Number.isFinite(state.xag)&&Number.isFinite(state.fx)?state.xag*state.fx/OZ:null}
function render(){const g=pg(); if(Number.isFinite(g)){ STQuote.updateAnswer("home",state.quote);$("priceDonHero").textContent=won(g*3.75);$("price100g").textContent=won(g*100);$("price500g").textContent=won(g*500);$("price1kg").textContent=won(g*1000);calc()}
 if(Number.isFinite(state.xag))$("xagPrice").textContent="$"+state.xag.toFixed(2);if(Number.isFinite(state.fx))$("usdKrw").textContent=STQuote.fxWon(state.fx);
 if(state.historyModel&&state.historyModule){const m=state.historyModel,lib=state.historyModule;for(const [id,n] of [["change1d",1],["change1w",7],["change1m",30],["change1y",365]]){const v=m.metrics[n];$(id).textContent=lib.metricText(v);$(id).className=cls(v?.pct);$(id+"Date").textContent=lib.metricDate(v)}}

}
function saveLocal(k,v){try{localStorage.setItem(k,JSON.stringify({t:Date.now(),v}))}catch(e){}}
function readLocal(k,maxAge){try{const x=JSON.parse(localStorage.getItem(k)||"null");return x&&Date.now()-x.t<=maxAge?x.v:null}catch(e){return null}}
async function get(u){const bounded=u.startsWith(API.history)||u===API.current,controller=bounded?new AbortController():null,timer=controller?setTimeout(()=>controller.abort(),35000):null;try{const r=await fetch(u,{cache:"no-store",...(controller?{signal:controller.signal}:{})});if(!r.ok)throw new Error(r.status);const d=await r.json();if(u.startsWith(API.history)&&Array.isArray(d)&&r.headers.get("X-Silver-Cache-State")==="stale")Object.defineProperty(d,"snapshotStatus",{value:"saved"});return d}finally{if(timer)clearTimeout(timer)}}
async function getStable(u,key,maxAge,validate=()=>true){try{const d=await get(u);if(!validate(d))throw Error("invalid data");saveLocal(key,d);return {d,stale:d?.snapshotStatus==="saved"||d?.finalCache==="stale"}}catch(e){const d=readLocal(key,maxAge);if(d&&validate(d))return {d,stale:true};throw e}}
// One accepted quote drives every silver view, regardless of response order.
function acceptsSilver(d){
 if(!STQuote.current(d)||!Number.isFinite(d.xagUsd*d.usdKrw*1000))return false;
 const old=state.quote;
 if(!STQuote.current(old))return true;
 const dt=Date.parse(d.updatedAt)-Date.parse(old.updatedAt);
 if(dt<0||d.fxDate<old.fxDate)return false;
 if(dt===0){
  const fetched=Date.parse(d.fetchedAt)-Date.parse(old.fetchedAt);
  if(fetched<0||fetched===0&&(d.xagUsd!==old.xagUsd||d.usdKrw!==old.usdKrw))return false;
 }
 return true;
}
function updateHistory(){
 const lib=state.historyModule;
 const m=lib?.homeHistory(state.historyRaw,state.quote);
 state.historyModel=m||null;
 if(!m)return false;
 $("homeChangeStatus").textContent=(state.historyStale?"최근 저장 일별 자료":"일별 조회 자료")+" · 가격 기준 "+STQuote.stamp(state.quote.updatedAt)+" · 이전 일별 평균가격 비교";
 $("historyStatus").textContent=(state.historyStale?"최근 저장 일별 자료":"일별 자료")+" · 마지막 관측일 "+m.last;
 return true;
}
function clearCurrentMetrics(){
 for(const id of ["change1d","change1w","change1m","change1y"]){
  $(id).textContent="자료 없음";$(id).className="";$(id+"Date").textContent="기준일 확인 불가";
 }
 $("homeChangeStatus").textContent="새 시세와 비교할 일별 자료가 부족합니다.";
 $("rangeNow").textContent="$"+state.xag.toFixed(2);
 $("rangePositionText").textContent=$("checkPosition").textContent="1년 범위 확인 불가";
 $("rangeInterpret").textContent="새 시세와 비교할 일별 자료가 필요합니다.";
 $("rangeDot").style.visibility="hidden";$("rangeFill").style.width="0";
 $("rangeBadge").textContent="XAG/USD";
}
function applySilver(d,stale=false){
 if(!acceptsSilver(d))return false;
 const changed=state.quote&&(state.quote.xagUsd!==d.xagUsd||state.quote.updatedAt!==d.updatedAt);
 state.quote=window.STUnitPending=d;state.xag=d.xagUsd;state.fx=d.usdKrw;
 $("apiStatus").textContent=stale?"최근 저장 시세":"시세 기준값 확인";
 $("apiStatus").classList.toggle("ok",!stale);
 $("updatedAt").textContent=STQuote.stamp(d.updatedAt);$("fxDate").textContent=d.fxDate;
 const ready=updateHistory();
 if(changed&&!ready)clearCurrentMetrics();
 render();
 window.dispatchEvent(new CustomEvent("st:silver-current",{detail:{quote:d,stale}}));
 if(ready)window.dispatchEvent(new Event("st:home-history-ready"));
 if(state.estimate)showPremium(state.estimate);
 return true;
}
function refreshFailed(){
 $("apiStatus").classList.remove("ok");
 $("apiStatus").textContent=state.quote?"갱신 실패 · 이전 시세 유지":"현재 시세 연결 확인 필요";
 if(!state.quote)$("priceDonHero").textContent="가격 확인 불가";
}
window.STHomeSilver={
 refresh(d){
  if(!applySilver(d,d?.snapshotStatus==="saved"))return false;
  saveLocal("st_current_v494",d);
  return true;
 },
 failed:refreshFailed
};
async function load(){
 const histJob=getStable(API.history,"st_history_v5507",7*24*60*60*1000,d=>Array.isArray(d)&&d.length>=2).catch(()=>null);
 // The two server-rendered sections can have read different cache generations.
 const initial=window.STUnitPending;
 applySilver(initial,true);
 if(window.STOverviewSilver&&(!state.quote||Date.parse(window.STOverviewSilver.updatedAt)>Date.parse(state.quote.updatedAt))){
  applySilver(window.STOverviewSilver,true);
 }
 const before=state.quote;
 try{
   const {d,stale}=await getStable(API.current,"st_current_v494",6*60*60*1000,acceptsSilver);
   if((!stale||state.quote===before)&&!applySilver(d,stale)&&state.quote===before)refreshFailed();
 }catch(e){if(state.quote===before)refreshFailed()}
 setTimeout(loadPremium,700);
 try{
   const result=await histJob,lib=await import("/home-history-v5507.js");
   if(!result)throw Error("history unavailable");
   state.historyRaw=result.d;state.historyStale=result.stale;state.historyModule=lib;
   if(!updateHistory())throw Error("history validation failed");
   render();
   window.dispatchEvent(new Event("st:home-history-ready"));
 }catch(e){
   for(const id of ["change1d","change1w","change1m","change1y"]){if(!/%/.test($(id).textContent)&&$(id).textContent!=="자료 없음"){$(id).textContent="자료 없음";$(id+"Date").textContent="기준일 확인 불가"}}
   if(!$("homeChangeStatus").textContent.includes("가격 기준"))$("homeChangeStatus").textContent="자료 연결 실패 또는 관측일 부족 · 수치 미제공";
   if(!$("homeHistoryChart").querySelector("svg")){$("rangePositionText").textContent="1년 범위 확인 불가";$("silverTrendChange").textContent="그래프 자료 확인 불가";$("silverTrendRange").textContent="유효한 과거 관측을 확보하면 다시 표시합니다."}
   window.dispatchEvent(new Event("st:home-history-unavailable"));
 }
 try{
   const {d,stale}=await getStable(API.longterm,"st_longterm_v547",14*24*60*60*1000,STLongterm.valid);
   state.longterm=d;renderLongterm();if($("longtermStatus"))$("longtermStatus").textContent=STLongterm.status(d,stale)
 }catch(e){
   document.querySelectorAll('[id^="mdd"]').forEach(x=>{if(!x.id.includes("date")&&!/%/.test(x.textContent))x.textContent="자료 확인 필요"});
   if(!/%/.test($("fedSummary").textContent))$("fedSummary").textContent="해당 기간의 검증된 자료가 없습니다."
 }
}


function showPremium(raw){
 try{
  const d=STQuote.premium(raw,state.quote),l=STQuote.labels(d);
  state.estimate=l.actual?null:raw;
  const set=(id,v)=>{if($(id))$(id).textContent=v};
  for(const [id,value] of [["premiumIntl",d.theoretical1kg],["premiumKbBuy",d.customerBuy]]){
    if($(id))$(id).dataset.price=String(value);
  }
  set("premiumIntl",won(d.theoretical1kg));set("premiumKbBuy",won(d.customerBuy));set("heroPctBasis",l.reference);set("premiumPctBasis",l.reference);set("premiumPct",pct(d.premiumPct));
  set("premiumKbLabel",l.buy);set("premiumKbSell",won(d.customerSell));set("premiumSellLabel",l.sell);set("premiumBasisLabel",l.basis);set("costBasisLabel",l.cost);
  set("premiumHeroLabel",l.actual?"실버바 1kg 고시 구매비용 차이":"실버바 1kg 예상 추가 비용");set("premiumHeroRule",l.rule);const modeText=l.actual?"은행 고시"+(d.snapshotStatus==="saved"?" · 최근 저장값":""):"은행 고시 미확인 · 예상값";set("premiumHeroStatus",modeText);set("premiumModeBadge",l.actual?modeText:"은행 고시 미확인 · 거래조건 기준 예상값");for(const id of ["premiumHeroStatus","premiumModeBadge"])if($(id))$(id).dataset.mode=d.mode;set("premiumSource",l.source);
 }catch(e){
  const cached=/\d/.test($("premiumKbBuy")?.textContent||"");
  if(!cached){$("premiumKbBuy").textContent="가격 확인 불가";$("premiumHeroStatus").textContent="은행 가격 확인 불가";$("premiumModeBadge").textContent="은행 가격 확인 불가 · 거래조건 확인 필요";}
  else{$("premiumHeroStatus").textContent=($("premiumKbLabel").textContent.includes("예상")?"은행 고시 미확인 · 예상값":"은행 고시")+" · 저장값 · 갱신 실패";$("premiumModeBadge").textContent=$("premiumHeroStatus").textContent;$("premiumSource").textContent+=" · 새 데이터 연결 실패, 저장값 유지";}
 }
}

async function loadPremium(){showPremium(await get(API.premium).catch(()=>null))}
function calc(){const g=pg();if(!Number.isFinite(g))return;const a=Math.max(0,Number($("amount").value||0)),u=Number($("unit").value);$("calcValue").textContent=won(g*a*u)}
if($("amount"))$("amount").addEventListener("input",calc);if($("unit"))$("unit").addEventListener("change",calc);if($("calculateBtn"))$("calculateBtn").addEventListener("click",calc);
function renderMdd(y){const m=state.longterm?.metrics?.[y]?.silverMdd;const el=$("mdd"+y),de=$("mdd"+y+"date");if(!m){el.textContent="—";return}el.textContent=pct(m.value);el.className="down";de.textContent=`${String(m.peakDate).slice(0,10)} → ${String(m.troughDate).slice(0,10)}`}
function drawLines(canvas, series, keys){const ctx=canvas.getContext("2d"),dpr=devicePixelRatio||1,w=canvas.clientWidth||900,h=300;canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);if(!series?.length)return;const vals=series.flatMap(x=>keys.map(k=>Number(x[k])).filter(Number.isFinite));if(!vals.length)return;let min=Math.min(...vals),max=Math.max(...vals),span=max-min||1;min-=span*.08;max+=span*.08;span=max-min;const L=42,R=12,T=15,B=25;ctx.strokeStyle="#e5e9ef";ctx.fillStyle="#7b8491";ctx.font='11px sans-serif';for(let i=0;i<4;i++){let yy=T+(h-T-B)*i/3,v=max-span*i/3;ctx.beginPath();ctx.moveTo(L,yy);ctx.lineTo(w-R,yy);ctx.stroke();ctx.fillText(v.toFixed(0),4,yy+4)}const xx=i=>L+i*(w-L-R)/Math.max(1,series.length-1),yy=v=>h-B-(v-min)/span*(h-T-B);const colors=["#596574","#b28b2e"];keys.forEach((k,ki)=>{ctx.beginPath();series.forEach((p,i)=>{const v=Number(p[k]);if(!Number.isFinite(v))return;i?ctx.lineTo(xx(i),yy(v)):ctx.moveTo(xx(i),yy(v))});ctx.strokeStyle=colors[ki];ctx.lineWidth=2.4;ctx.stroke()})}
function renderCompare(y){const m=state.longterm?.metrics?.[y];if(!m)return;$("silverReturn").textContent=pct(m.silverReturn);$("silverReturn").className=cls(m.silverReturn);$("goldReturn").textContent=pct(m.goldReturn);$("goldReturn").className=cls(m.goldReturn);$("riskCompare").textContent=`은 MDD ${pct(m.silverMdd?.value)} · 금 MDD ${pct(m.goldMdd?.value)}`;
 const comp=state.longterm.seriesByYears[y]||[];drawLines($("compareChart"),comp,["silverIndex","goldIndex"]);if($("comparePeriod"))$("comparePeriod").textContent="공통 관측 기간 "+m.period.actualFrom+" ~ "+m.period.actualTo+" · "+m.period.observations.toLocaleString("ko-KR")+"일"}
function renderFed(id){const c=state.longterm?.cycles?.find(x=>x.id===id);if(!c||!c.silver||!c.gold){$("fedSummary").textContent="해당 구간 데이터가 충분하지 않습니다.";return}$("fedSummary").innerHTML=`${c.label}: 은 <b class="${cls(c.silver.change)}">${pct(c.silver.change)}</b> · 금 <b class="${cls(c.gold.change)}">${pct(c.gold.change)}</b>`;
 const gm=new Map(c.gold.series.map(x=>[String(x.date).slice(0,7),x.index]));const joined=c.silver.series.map(x=>({date:x.date,silverIndex:x.index,goldIndex:gm.get(String(x.date).slice(0,7))})).filter(x=>Number.isFinite(x.goldIndex));drawLines($("fedChart"),joined,["silverIndex","goldIndex"])}
function renderLongterm(){[5,10,20].forEach(renderMdd);renderCompare(20);renderFed("2022-2023")}
document.querySelectorAll(".compare-range").forEach(b=>b.onclick=()=>{document.querySelectorAll(".compare-range").forEach(x=>x.classList.remove("active"));b.classList.add("active");renderCompare(Number(b.dataset.years))});
document.querySelectorAll(".fed-cycle").forEach(b=>b.onclick=()=>{document.querySelectorAll(".fed-cycle").forEach(x=>x.classList.remove("active"));b.classList.add("active");renderFed(b.dataset.cycle)});
window.addEventListener("resize",()=>{if(state.longterm){const y=Number(document.querySelector(".compare-range.active")?.dataset.years||20);renderCompare(y);renderFed(document.querySelector(".fed-cycle.active")?.dataset.cycle||"2022-2023")}});
const analysisDetails=$("homeAnalysisDetails");
function openHash(){if(!analysisDetails||!location.hash)return;const target=document.getElementById(location.hash.slice(1));if(target&&analysisDetails.contains(target)){analysisDetails.open=true;requestAnimationFrame(()=>target.scrollIntoView())}}
if(analysisDetails){analysisDetails.addEventListener("toggle",()=>{if(analysisDetails.open&&state.longterm){renderCompare(Number(document.querySelector(".compare-range.active")?.dataset.years||20));renderFed(document.querySelector(".fed-cycle.active")?.dataset.cycle||"2022-2023")}});window.addEventListener("hashchange",openHash);openHash()}
load();
