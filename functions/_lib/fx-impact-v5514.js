import {readHomeHistorySnapshot} from "./home-history-cache-v5510.js";
import {storedImpact,persistImpact,PERIODS24,METALS24} from "./impact-store-v5524.js";
import {analysisCache} from "./analysis-cache-v5522.js";
// V55.0-14: derived reference-price attribution, using existing caches only.
import {DAY,windowDates} from "./multi-asset-v526.js";
import {impactWindow,adaptGoldSnapshot,adaptKrwSnapshot} from "./commodity-engine-v550.js";
import {releaseMode} from "./release-config-v531.js";
const IDS=METALS24;
export const WINDOWS=PERIODS24;
const LABEL={XAG:"은",XAU:"금",XPT:"백금",XPD:"팔라듐"};
const PERIOD={30:"30일",90:"90일",365:"1년",1826:"5년"};
const safeParse=(text,max)=>typeof text==="string"&&text.length<=max?JSON.parse(text):null;
const goodDate=t=>typeof t==="string"&&Number.isFinite(Date.parse(t));
const stamp=t=>goodDate(t)?new Date(t).toISOString().slice(0,16).replace("T"," ")+" UTC":"확인 불가";
const near=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const fmt=(n,unit)=>{const v=Number(n.toFixed(2));return (v>0?"+":"")+v.toFixed(2)+unit};
const pp=n=>fmt(n,"%p"),pct=n=>fmt(n,"%");
const date=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)?d:"확인 불가";
function candidate(id,p){
 // v547 edge keys are bound to a symbol by the existing producer. All other snapshots must self-identify.
 return adaptGoldSnapshot(id,p);
}
export function calculateImpact({metals,fx,ids=IDS,now=Date.now()}){
 const active=IDS.filter(id=>ids.includes(id)),out=[];
 // Invalid dates must remain visible to the validator even outside a window.
 const range=windowDates(1826,now);
 const trim=s=>({...s,rows:s.rows.filter(r=>!r.period||!/^\d{4}-\d{2}-\d{2}$/.test(r.period)||r.period>=range.from&&r.period<=range.to)});
 const prepared=Object.fromEntries(active.map(id=>[id,(metals[id]??[]).map(p=>candidate(id,p)).filter(Boolean).map(trim)]));
 const rates=fx.map(adaptKrwSnapshot).filter(Boolean).map(trim);
 for(const days of WINDOWS){
  const {from,to}=windowDates(days,now),rows=[],evaluate=impactWindow(from,to,now);
  for(const id of active){
   const choices=[];
   for(const s of prepared[id])for(const f of rates){
    try{
     const v=evaluate(id,s,f);
     if(!v||!near(v.usdReturnPct+v.fxReturnPct+v.interactionPct,v.totalPct))continue;
     choices.push({id,...v,metalAt:s.fetchedAt,fxAt:f.fetchedAt});
    }catch{}
   }
   // Prefer latest common observation, then wider matched coverage, then newest ingestion.
   choices.sort((a,b)=>b.period.actualTo.localeCompare(a.period.actualTo)||b.period.observations-a.period.observations||Date.parse(b.metalAt)-Date.parse(a.metalAt)||Date.parse(b.fxAt)-Date.parse(a.fxAt));
   rows.push(choices[0]??{id,period:null});
  }
  out.push({days,from,to,rows});
 }
 return out;
}
async function dbRead(db,table,key){
 if(!db)return null;
 try{const row=await db.prepare("SELECT payload FROM "+table+" WHERE resource=?1").bind(key).first();return safeParse(row?.payload,1200000)}catch{return null}
}
async function edgeRead(id,suffix){
 try{
  const r=await caches.default.match(new Request("https://silver-today.com/__edgecache/raw-"+id+"-"+suffix));
  const p=r&&safeParse(await r.text(),4000000);
  if(!p||p.symbol!=null&&p.symbol!==id)return null;
  if(p.symbol===id)return p;
  return suffix==="v547"?{...p,symbol:id}:null;
 }catch{return null}
}
export async function readImpact(c,now=Date.now()){
 // No production data reads on preview/alternate hosts, no public API or refresh.
 if(new URL(c.request.url).hostname!=="silver-today.com")return null;
 const db=c.env?.COPPER_DB;
 const ids=releaseMode(c)==="live"?IDS:["XAG"];
 const cache=analysisCache(c,"impact-"+ids.length,now),hit=await cache.read();
 if(hit)return hit;
 const shared=ids===IDS&&c.request.method==="GET"&&new URL(c.request.url).protocol==="https:";
 const saved=shared?await storedImpact(db,now):null;
 if(saved&&now-saved.at<45*60000&&saved.groups[0].to===windowDates(30,now).to)return saved.groups;
 const previous=()=>saved.groups.map(g=>({...g,fallbackAt:new Date(saved.at).toISOString()}));
 // Silver raw history is regional. Avoid rebuilding 12 other rows if a full
 // replacement is impossible and a verified result is already available.
 const silver=Promise.all([edgeRead("XAG","v547"),edgeRead("XAG","8500-v36")]);
 const silverSources=await silver;
 if(!silverSources.some(Boolean)){
  if(saved)return previous();
  if(shared)silverSources.push(await readHomeHistorySnapshot(c,now));
 }
 const [metalResults,fx]=await Promise.all([
  Promise.all(ids.map(async id=>{
   const sources=id==="XAG"?silverSources:
    [dbRead(db,"metal_cache_v531","history-"+id),...(id==="XAU"?[edgeRead(id,"v547")]:id==="XPT"?[dbRead(db,"metal_pt_cache_v5321","history-XPT-365")]:[])];
   return [id,(await Promise.all(sources)).filter(Boolean)];
  })),
  Promise.all([365,1826].map(d=>dbRead(db,"metal_fx_cache_v5313","fx-history-"+d)))
 ]);
 const groups=calculateImpact({metals:Object.fromEntries(metalResults),fx:fx.filter(Boolean),ids,now});
 const rows=groups.flatMap(g=>g.rows);
 const complete=rows.every(r=>r.period);
 // Never replace a newer observation with an older endpoint or mix windows.
 if(saved&&(!complete||groups.some((g,i)=>g.rows.some((r,j)=>r.period.actualTo<saved.groups[i].rows[j].period.actualTo)))){
  return previous();
 }
 if(complete){
  cache.save(groups,rows.flatMap(r=>[r.metalAt,r.fxAt]));
  if(shared)persistImpact(c,{groups,at:now});
 }
 return groups;
}
function table(group){
 return '<div class="table-wrap table-wide"><table aria-label="'+PERIOD[group.days]+' 국제가격과 환율 기여도"><thead><tr><th scope="col">금속 / 실제 관측일</th><th scope="col">국제가격</th><th scope="col">환율</th><th scope="col">교차효과</th><th scope="col">원화 변화</th></tr></thead><tbody>'+group.rows.map(r=>{
  if(!r.period)return '<tr><th scope="row">'+LABEL[r.id]+'</th><td colspan="4">검증된 기간 자료 없음</td></tr>';
  const p=r.period;
  return '<tr><th scope="row">'+LABEL[r.id]+'<br><small>'+date(p.actualFrom)+' ~ '+date(p.actualTo)+'<br>'+p.observations+'일 ('+p.coveragePct.toFixed(1)+'%) · 최대 공백 '+p.maxGap+'일<br>환율 없는 가격일 '+r.unmatchedFx+'일</small></th><td>'+pp(r.usdReturnPct)+'</td><td>'+pp(r.fxReturnPct)+'</td><td>'+pp(r.interactionPct)+'</td><td><strong>'+pct(r.totalPct)+'</strong></td></tr>';
 }).join("")+'</tbody></table></div><p class="muted">요청 범위 '+group.from+' ~ '+group.to+' (UTC) · 표시 수치의 반올림으로 합계에 차이가 날 수 있습니다.</p>'+
 (group.rows.some(r=>r.period)?'<details><summary>자료 수집 시각</summary>'+group.rows.filter(r=>r.period).map(r=>'<p>'+LABEL[r.id]+' · 금속 '+stamp(r.metalAt)+' · 환율 '+stamp(r.fxAt)+'</p>').join("")+'</details>':"");
}
export function impactHTML(groups){
 if(!Array.isArray(groups)||!groups.some(g=>g.rows.some(r=>r.period)))return "";
 const first=groups.find(g=>g.days===30);
 const note=first.fallbackAt?'<p class="muted" data-impact-fallback="1">갱신 자료가 부족해 이전 검증 결과를 표시합니다. 계산 시각 '+stamp(first.fallbackAt)+' · 아래 실제 관측일을 확인하세요.</p>':"";
 return note+'<div class="ratio-chart-card"><h3>최근 30일 원화 가격 변화</h3>'+table(first)+groups.filter(g=>g.days!==30).map(g=>'<details><summary>'+PERIOD[g.days]+' 기여도 보기</summary>'+table(g)+'</details>').join("")+
 '<p class="source">Gold API USD 일별 평균 · Frankfurter USD/KRW 일별 참고환율(공급처 혼합값) · Silver Today 자체 계산. 금속별로 관측일이 다를 수 있어 순위를 제공하지 않습니다. 과거 참고가격 변동의 산술 분해이며 시장의 인과관계, 실물 구매가 또는 수익률 예측이 아닙니다.</p></div>';
}
