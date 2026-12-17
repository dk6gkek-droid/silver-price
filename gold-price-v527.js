/* V52.7 gold page: no sample prices; read-only same-origin preview APIs. */
(function(){
"use strict";
const $=id=>document.getElementById(id), DAY=86400000,OZ=31.1034768;
const pos=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v;
const fmt=n=>Math.round(n).toLocaleString("ko-KR");
const usd=n=>n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=n=>(n>0?"+":"")+n.toFixed(2)+"%";
const stamp=v=>new Date(v).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"});
const recent=(v,max)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.now()-Date.parse(v)<=max&&Date.parse(v)<=Date.now()+600000;
const close=(a,b)=>pos(a)&&pos(b)&&Math.abs(a/b-1)<1e-7;
function parseQuote(d){
 if(d?.version!=="v526"||d.symbol!=="XAU"||d.nativeCurrency!=="USD"||d.nativeUnit!=="troy oz"||!pos(d.priceUsd)||!recent(d.updatedAt,4*DAY)||!recent(d.dataStatus?.quoteFetchedAt,2*DAY)||!["fresh","cached","saved"].includes(d.dataStatus?.quote))throw Error("invalid quote");
 const f=d.fx,k=d.krw;
 const valid=day(f?.date)&&recent(f.date,7*DAY)&&Date.parse(f.date)<=Date.now()&&pos(f.usdKrw)&&close(k?.perGram,d.priceUsd*f.usdKrw/OZ)&&close(k?.perDon,k?.perGram*3.75)&&close(k?.perTroyOz,d.priceUsd*f.usdKrw)&&recent(d.dataStatus?.fxFetchedAt,2*DAY)&&["fresh","cached","saved"].includes(d.dataStatus?.fx);
 return {...d,krw:valid?k:null,fx:valid?f:null};
}
function parseHistory(d,c,days){
 const p=d?.period,st=d?.periodStats;
 if(d?.version!=="v526"||d.symbol!=="XAU"||d.currency!==c||d.unit!=="troy oz"||!recent(d.generatedAt,DAY)||!recent(d.dataStatus?.priceFetchedAt,7*DAY)||!day(p?.requestedFrom)||!day(p?.requestedTo)||!day(p.actualFrom)||!day(p.actualTo)||p.actualFrom<p.requestedFrom||p.actualTo>p.requestedTo||p.actualFrom>p.actualTo||(Date.parse(p.requestedTo)-Date.parse(p.requestedFrom))/DAY+1!==days||p.requestedTo!==new Date(Date.now()-DAY).toISOString().slice(0,10)||!Number.isInteger(p.observations)||p.observations<1||typeof p.complete!=="boolean"||!Array.isArray(d.points)||d.points.length<1||d.points.length>p.observations||d.points.length>400)throw Error("invalid history");
 if(c==="KRW"&&!recent(d.dataStatus?.fxFetchedAt,7*DAY))throw Error("invalid FX history");
 let prev="";
 const points=d.points.map(r=>{if(!day(r?.date)||r.date<=prev||r.date<p.actualFrom||r.date>p.actualTo||!pos(r.price))throw Error("invalid point");prev=r.date;return {date:r.date,price:c==="KRW"?r.price/OZ:r.price}});
 if(points[0].date!==p.actualFrom||points.at(-1).date!==p.actualTo)throw Error("invalid edges");
 const coverage=p.observations>=Math.max(2,Math.ceil(days*.55))&&(Date.parse(p.actualFrom)-Date.parse(p.requestedFrom))/DAY<=7&&(Date.parse(p.requestedTo)-Date.parse(p.actualTo))/DAY<=7&&(Date.parse(p.actualTo)-Date.parse(p.actualFrom))/DAY>=days-15&&finite(p.maxGapDays)&&p.maxGapDays<=14&&p.maxGapDays>=1;
 let stats=null;
 if(p.complete&&coverage&&st&&finite(st.returnPct)&&st.returnPct>-100&&finite(st.mddPct)&&st.mddPct<=0&&st.mddPct>-100&&day(st.peakDate)&&day(st.troughDate)&&st.peakDate<=st.troughDate&&st.peakDate>=p.actualFrom&&st.troughDate<=p.actualTo&&Math.abs(st.returnPct-(points.at(-1).price/points[0].price-1)*100)<1e-5){
  const recovered=day(st.recoveryDate)&&st.recoveryDate>st.troughDate&&st.recoveryDate<=p.actualTo&&st.recoveryDays===(Date.parse(st.recoveryDate)-Date.parse(st.troughDate))/DAY;
  stats={...st,recoveryDate:recovered?st.recoveryDate:null,recoveryDays:recovered?st.recoveryDays:null};
 }
 return {...d,points,periodStats:stats};
}
async function request(path,controller,ms){
 const timer=setTimeout(()=>controller.abort(),ms);
 try{const r=await fetch(path,{signal:controller.signal,cache:"no-store",headers:{Accept:"application/json"}});if(!r.ok){let d=null;try{d=await r.json()}catch{}const e=Error("http "+r.status);e.status=r.status;e.apiError=["invalid_request","invalid_asset_currency_period","history_not_enabled_for_symbol","history_unconfigured","asset_history_unavailable","no_valid_observations","preview_disabled"].includes(d?.error)?d.error:null;const s=d?.diagnostic?.source,k=d?.diagnostic?.code,u=d?.diagnostic?.upstreamStatus;e.diagnostic={source:["history","fx","spot","internal"].includes(s)?s:null,code:["network_error","redirect_blocked","timeout","upstream_http","invalid_json","body_read_error","body_too_large","quote_schema","history_schema","fx_schema","cooldown","invalid_cache","no_observations","unknown"].includes(k)?k:null,upstreamStatus:Number.isInteger(u)&&u>=300&&u<=599?u:null};throw e};return await r.json()}finally{clearTimeout(timer)}
}
function historyError(e){const d=e?.diagnostic||{},source=d.source==="history"?"과거 가격":d.source==="fx"?"과거 환율":d.source==="spot"?"현재가":"데이터";const suffix=[e?.status?"HTTP "+e.status:null,e?.apiError||null,d.source||null,d.code||null,d.upstreamStatus?"공급사 HTTP "+d.upstreamStatus:null].filter(Boolean).join(" / ");if(e?.name==="AbortError")return "조회 시간 초과 · 잠시 후 다시 확인해 주세요.";return source+" 조회 불가"+(suffix?" ("+suffix+")":" (응답 검증 또는 연결 오류)")+". "+(d.source==="fx"?"달러 그래프를 선택하면 국제 가격을 확인할 수 있습니다.":"잠시 후 다시 확인해 주세요.")}
function resetQuote(){for(const id of ["gold-don","gold-gram","gold-oz","gold-usd","gold-fx"])$(id).textContent="—"}
let quoteBusy=false,lastQuote=null;
try{lastQuote=parseQuote(JSON.parse($("quote-date").getAttribute("data-initial-quote")))}catch{}
function validLastQuote(){try{return parseQuote(lastQuote)}catch{return null}}
function renderQuote(d,stored=false){
 resetQuote();
 $("gold-usd").textContent="$"+usd(d.priceUsd);
 if(d.krw){$("gold-don").textContent=fmt(d.krw.perDon);$("gold-gram").textContent=fmt(d.krw.perGram)+"원";$("gold-oz").textContent=fmt(d.krw.perTroyOz)+"원";$("gold-fx").textContent=usd(d.fx.usdKrw)+"원"}
 const saved=stored||d.dataStatus.quote==="saved"||d.dataStatus.fx==="saved";
 $("quote-state").textContent=d.krw?(saved?"최근 저장 시세":"참고 시세"):(saved?"최근 저장 시세 · 환율 확인 필요":"환율 확인 필요");
 $("quote-date").textContent="금 가격 기준 "+stamp(d.updatedAt)+" (한국시간)"+(d.fx?" · 환율 기준일 "+d.fx.date:" · 원화 환산 불가")+(stored?" · 최근 저장값":" · 통상 1시간 캐시, 저장값은 더 오래될 수 있음")+" · 실시간 체결가 아님.";
}
async function loadQuote(){
 if(quoteBusy)return;quoteBusy=true;const b=$("quote-retry");b.disabled=true;
 const previous=validLastQuote();
 if(previous){renderQuote(previous,true);$("quote-state").textContent="최근 저장 시세 · 갱신 중"}else{resetQuote();$("quote-state").textContent="조회 중";$("quote-date").textContent="가격과 환율을 확인하고 있습니다."}
 try{
  const d=parseQuote(await request("/api/market-quote-v526?symbol=XAU",new AbortController(),30000));
  lastQuote=d;renderQuote(d);
 }catch{
  const saved=validLastQuote();
  if(saved){renderQuote(saved,true);$("quote-state").textContent="최근 저장 시세 · 갱신 실패";$("quote-date").textContent+=" · 새 시세 확인 불가"}
  else{resetQuote();$("quote-state").textContent="조회 불가";$("quote-date").textContent="현재 시세를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요."}
 }finally{b.disabled=false;quoteBusy=false}
}
const ns="http://www.w3.org/2000/svg";
function element(name,attrs,text){
 const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;
}
function draw(points,c,days){
 const svg=$("gold-chart");svg.replaceChildren();
 const width=Math.max(270,Math.min(800,Math.round(svg.parentElement.clientWidth||640))),height=width<400?195:230,left=width<400?64:85,right=width-16,top=16,bottom=height-32;
 svg.setAttribute("viewBox","0 0 "+width+" "+height);
 const values=points.map(r=>r.price),low=Math.min(...values),high=Math.max(...values),pad=(high-low||high*.02)*.09,lo=Math.max(0,low-pad),hi=high+pad;
 const a=Date.parse(points[0].date),b=Date.parse(points.at(-1).date),x=r=>a===b?(left+right)/2:left+(Date.parse(r.date)-a)/(b-a)*(right-left),y=r=>bottom-(r.price-lo)/(hi-lo)*(bottom-top);
 for(let i=0;i<5;i++){const ratio=i/4,yy=top+(bottom-top)*ratio,label=hi-(hi-lo)*ratio;svg.append(element("line",{x1:left,y1:yy,x2:right,y2:yy,stroke:"#dedbd3"}),element("text",{x:left-7,y:yy+4,"text-anchor":"end","font-size":11,fill:"#52565a"},c==="KRW"?fmt(label):"$"+Math.round(label).toLocaleString("en-US")))}
 let path="",prev=null;for(const r of points){const split=!prev||(Date.parse(r.date)-Date.parse(prev.date))/DAY>(days<=370?14:45);path+=(split?"M":"L")+x(r).toFixed(2)+" "+y(r).toFixed(2)+" ";prev=r}
 svg.append(element("path",{d:path,fill:"none",stroke:"#a57928","stroke-width":2.5,"stroke-linejoin":"round","stroke-linecap":"round"}));
 for(const r of points){if(points.length===1)svg.append(element("circle",{cx:x(r),cy:y(r),r:3,fill:"#a57928"}))}
 const first=points[0],last=points.at(-1);
 svg.append(element("text",{x:left,y:height-9,"font-size":11,fill:"#52565a"},first.date),element("text",{x:right,y:height-9,"text-anchor":"end","font-size":11,fill:"#52565a"},last.date===first.date?"":last.date));
 svg.setAttribute("aria-label","금 가격 "+first.date+"부터 "+last.date+"까지, "+(c==="KRW"?fmt(first.price)+"원에서 "+fmt(last.price)+"원/g":usd(first.price)+"달러에서 "+usd(last.price)+"달러/oz"));svg.removeAttribute("hidden");$("chart-empty").hidden=true;
}
let currency="KRW",days=365,active=null,lastGraph=null;
function resetHistory(message){
 lastGraph=null;$("gold-chart").replaceChildren();$("gold-chart").setAttribute("hidden","");$("chart-empty").hidden=false;$("chart-empty").textContent=message;
 for(const id of ["gold-return","gold-mdd","gold-recovery"])$(id).textContent="—";
}
async function loadHistory(){
 if(active)active.abort();const controller=new AbortController();active=controller;const c=currency,n=days;
 for(const b of document.querySelectorAll("[data-currency]"))b.setAttribute("aria-pressed",String(b.dataset.currency===c));
 for(const b of document.querySelectorAll("[data-days]"))b.setAttribute("aria-pressed",String(Number(b.dataset.days)===n));
 resetHistory("가격 데이터를 확인하는 중입니다.");$("history-state").textContent="조회 중";$("history-retry").disabled=true;
 try{
  const d=parseHistory(await request("/api/asset-history-v526?symbol=XAU&currency="+c+"&days="+n,controller,75000),c,n);
  if(active!==controller)return;
  lastGraph={points:d.points,c,n};draw(d.points,c,n);
  const p=d.period,s=d.periodStats;
  if(s){$("gold-return").textContent=pct(s.returnPct);$("gold-mdd").textContent=pct(s.mddPct);$("gold-recovery").textContent=s.mddPct===0?"하락 없음":s.recoveryDate?fmt(s.recoveryDays)+"일":"기간 내 미회복"}
  $("history-state").textContent=p.actualFrom+" ~ "+p.actualTo+" · "+fmt(p.observations)+"개 일별 관측 · "+(n<=370?"일별 평균":"월별 마지막 관측값 표시")+" · "+(s?"기간 통계 제공":"기간 데이터 부족 또는 검증 실패: 통계 미제공")+(d.dataStatus.price==="stale"||d.dataStatus.fx==="stale"?" · 저장 데이터":"")+" · 가격 변화만, 배당·비용 제외";
 }catch(e){if(active===controller){resetHistory("가격 그래프를 확인할 수 없습니다.");$("history-state").textContent=historyError(e)}}
 finally{if(active===controller){active=null;$("history-retry").disabled=false}}
}
$("quote-retry").addEventListener("click",loadQuote);$("history-retry").addEventListener("click",loadHistory);
for(const b of document.querySelectorAll("[data-currency]"))b.addEventListener("click",()=>{if(currency!==b.dataset.currency){currency=b.dataset.currency;loadHistory()}});
for(const b of document.querySelectorAll("[data-days]"))b.addEventListener("click",()=>{if(days!==Number(b.dataset.days)){days=Number(b.dataset.days);loadHistory()}});
window.addEventListener("resize",()=>{if(lastGraph)draw(lastGraph.points,lastGraph.c,lastGraph.n)});
loadQuote();loadHistory();
})();