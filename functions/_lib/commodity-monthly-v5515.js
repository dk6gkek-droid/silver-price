// Monthly nominal USD reference-price analysis; never mix with existing daily metals or live FX.
import {analyzeBasket} from "./commodity-engine-v550.js";
const DAY=86400000;
export const IDS=Object.freeze(["AL","NI","ZN","OIL_AVG"]);
export const YEARS=Object.freeze([1,3,5,10,20]);
export const META=Object.freeze({
 AL:{label:"알루미늄",unit:"metric ton",display:"USD/톤",benchmark:"LME settlement, primary high-grade ingots",color:"#2563eb"},
 NI:{label:"니켈",unit:"metric ton",display:"USD/톤",benchmark:"LME settlement, cathodes",color:"#0f766e"},
 ZN:{label:"아연",unit:"metric ton",display:"USD/톤",benchmark:"LME settlement, high grade",color:"#9333ea"},
 OIL_AVG:{label:"원유 평균",unit:"barrel",display:"USD/배럴",benchmark:"Equal-weight Brent, Dubai and WTI spot average",color:"#b45309"}
});
export const SOURCE="https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Historical-Data-Monthly.xlsx";
export const CATALOG="https://datacatalog.worldbank.org/search/dataset/0038238/commodity-prices-history-and-projections";
export const TERMS="https://www.worldbank.org/ext/en/legal/terms-conditions/datasets";
const date=d=>typeof d==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(d);
const num=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))-1;
const month=n=>String(Math.floor(n/12)).padStart(4,"0")+"-"+String(n%12+1).padStart(2,"0");
const positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<1e9;
const safeText=v=>typeof v==="string"&&v.length>0&&v.length<=400;
export function validMonthly(b,now=Date.now()){
 if(b?.schema!=="pink-sheet-v5515"||b.sourceUrl!==SOURCE||b.catalogUrl!==CATALOG||!/^\d{4}-\d{2}-\d{2}$/.test(b.sourceDate??"")||!/^([a-f0-9]{64})$/.test(b.sha256??""))return false;
 const t=Date.parse(b.sourceDate+"T00:00:00Z");
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==b.sourceDate||t>now||now-t>45*DAY||b.from!=="2005-01"||!date(b.to)||b.to!==month(num(b.sourceDate.slice(0,7))-1))return false;
 const count=num(b.to)-num(b.from)+1;
 if(count<13||count>600||!b.series||Object.keys(b.series).length!==IDS.length)return false;
 return IDS.every(id=>{
  const s=b.series[id];
  return s?.unit===META[id].unit&&safeText(s.providers)&&Array.isArray(s.rows)&&s.rows.length===count&&s.rows.every((r,i)=>r?.period===month(num(b.from)+i)&&positive(r.price));
 });
}
export function analyzeMonthly(b,years,now=Date.now()){
 if(!YEARS.includes(years)||!validMonthly(b,now))return null;
 const start=month(num(b.to)-years*12);if(start<b.from)return null;
 const series=Object.fromEntries(IDS.map(id=>[id,{id,source:"World Bank Pink Sheet",benchmark:META[id].benchmark,unit:META[id].unit,currency:"USD",frequency:"monthly",aggregation:"monthly_average",fetchedAt:b.sourceDate+"T00:00:00Z",rows:b.series[id].rows}]));
 const result=analyzeBasket({ids:IDS,series,from:start,to:b.to,frequency:"monthly",aggregation:"monthly_average",currency:"USD",now});
 if(result.state!=="complete"||result.period.observations!==years*12+1)return null;
 const stats=IDS.map(id=>{
  const rows=b.series[id].rows,latest=rows.at(-1).price,mom=(latest/rows.at(-2).price-1)*100,yoy=(latest/rows.at(-13).price-1)*100;
  return {id,latest,mom,yoy,providers:b.series[id].providers,metrics:result.assets.find(a=>a.id===id).metrics};
 });
 if(stats.some(s=>![s.latest,s.mom,s.yoy].every(Number.isFinite)))return null;
 return {sourceDate:b.sourceDate,period:result.period,points:result.points,stats};
}
export function parseMonthlyQuery(url){
 try{const p=new URL(url).searchParams,k=[...p.keys()],v=p.get("years")??"5",y=Number(v);
 return k.length<=1&&k.every(x=>x==="years")&&String(y)===v&&YEARS.includes(y)?y:null}catch{return null}
}
const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const f=n=>n.toLocaleString("en-US",{maximumFractionDigits:2,minimumFractionDigits:2});
const pct=n=>(n>0?"+":"")+f(n)+"%";
function graph(points){
 const w=720,h=290,pad=48,values=points.flatMap(x=>IDS.map(id=>x.values[id])),lo=Math.min(100,...values),hi=Math.max(101,...values);
 const x=i=>pad+(w-2*pad)*i/(points.length-1),y=v=>16+(h-58)*(hi-v)/(hi-lo);
 const lines=IDS.map(id=>'<polyline fill="none" stroke="'+META[id].color+'" stroke-width="2.5" points="'+points.map((p,i)=>x(i).toFixed(2)+","+y(p.values[id]).toFixed(2)).join(" ")+'"/>').join("");
 return '<svg viewBox="0 0 720 290" role="img" aria-label="원자재 월평균 가격지수, 첫 관측월 100"><g fill="#475569" font-size="12">'+[lo,100,hi].filter((v,i,a)=>a.indexOf(v)===i).map(v=>'<line x1="'+pad+'" x2="'+(w-pad)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#cbd5e1"/><text x="'+(pad-5)+'" y="'+(y(v)+4)+'" text-anchor="end">'+f(v)+'</text>').join("")+lines+'<text x="'+pad+'" y="275">'+esc(points[0].period)+'</text><text x="'+(w-pad)+'" y="275" text-anchor="end">'+esc(points.at(-1).period)+'</text></g></svg><div class="legend">'+IDS.map(id=>'<span><i style="background:'+META[id].color+'"></i>'+META[id].label+'</span>').join("")+'</div>';
}
const CSS='*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#15243b;background:#f3f6fa}main{max-width:1080px;margin:auto;padding:24px 18px 48px}h1{font-size:clamp(25px,5vw,36px);letter-spacing:-1px;margin:16px 0 4px}h2{font-size:21px;margin:0 0 12px}.muted{font-size:14px;color:#475569}a{color:#075985}.card{background:#fff;border:1px solid #dce3eb;border-radius:14px;padding:18px;margin:16px 0}form{display:flex;flex-wrap:wrap;align-items:center;gap:12px}select,button{font:inherit;padding:9px 14px;border:1px solid #9caabb;border-radius:8px;background:#fff}button{background:#164d72;color:white;border-color:#164d72}svg{width:100%;height:auto}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{padding:10px 9px;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap}th:first-child,td:first-child{text-align:left}.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:13px}.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px}.notice{background:#fff6d7;padding:12px;border-left:4px solid #a16207}summary{cursor:pointer}';
export function renderMonthly(model,years){
 const table=model?'<div class="scroll"><table><thead><tr><th>원자재</th><th>마지막 월평균</th><th>전월 대비</th><th>전년 동월 대비</th><th>'+years+'년 변화</th><th>월평균 최대낙폭</th></tr></thead><tbody>'+model.stats.map(s=>'<tr><th scope="row">'+META[s.id].label+'</th><td>'+f(s.latest)+' '+META[s.id].display+'</td><td>'+pct(s.mom)+'</td><td>'+pct(s.yoy)+'</td><td>'+pct(s.metrics.returnPct)+'</td><td>'+pct(s.metrics.mddPct)+'</td></tr>').join("")+'</tbody></table></div>':"";
 const body=model?'<section class="card"><h2>가격 변화 비교</h2><p>공통 관측월 '+esc(model.period.actualFrom)+' ~ '+esc(model.period.actualTo)+' · '+model.period.observations+'개월 · 자료 발행일 '+esc(model.sourceDate)+'</p>'+table+'<p class="muted">금속은 미터톤(1,000kg), 원유는 배럴. 서로 다른 단위의 가격을 직접 비교하지 않고 변동률을 비교합니다.</p></section><section class="card"><h2>월평균 가격지수</h2><p class="muted">첫 공통 관측월 = 100</p>'+graph(model.points)+'<details><summary>관측월별 지수 표</summary><div class="scroll"><table><thead><tr><th>월</th>'+IDS.map(id=>'<th>'+META[id].label+'</th>').join("")+'</tr></thead><tbody>'+model.points.map(p=>'<tr><th scope="row">'+esc(p.period)+'</th>'+IDS.map(id=>'<td>'+f(p.values[id])+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></details></section><section class="card"><h2>계열별 원출처</h2>'+model.stats.map(s=>'<p>'+META[s.id].label+' · '+esc(s.providers)+'</p>').join("")+'</section>':'<p class="notice" role="status">승인·검증된 공통 월간 자료를 불러올 수 없습니다. 가격·그래프를 표시하지 않습니다.</p>';
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>산업금속·원유 월간 비교 | SilverToday 개발 미리보기</title><style>'+CSS+'</style></head><body><main><a href="/">SilverToday</a><h1>산업금속·원유 월간 가격 비교</h1><p class="muted">개발 미리보기 · 월별 국제 참고가격 · 실시간 시세 아님</p><form method="get"><label for="years">비교 기간</label><select id="years" name="years">'+YEARS.map(y=>'<option value="'+y+'"'+(y===years?' selected':'')+'>'+y+'년</option>').join("")+'</select><button>비교하기</button></form>'+body+'<section class="card"><h2>계산 기준</h2><p>World Bank Pink Sheet 명목 USD 월평균. 알루미늄·니켈·아연은 LME 기준, 원유는 Brent·Dubai·WTI 현물가격의 동일 가중 평균입니다. 2005년 이전 자료는 포함하지 않습니다(알루미늄·니켈 기준 변경). 누락월 보간 없이 모든 자산의 공통 월이 연속된 경우만 분석합니다. 월평균 최대낙폭은 일별·장중 최대낙폭과 다릅니다. 환율, 실물 프리미엄, 선물 롤오버, 세금, 수수료는 미포함입니다.</p><p>The World Bank: Commodity Prices - History and Projections: 출처는 위 계열별 명시. SilverToday가 기간별 변화·지수·낙폭을 계산했으며 World Bank의 제휴·승인을 뜻하지 않습니다.</p><p><a href="'+SOURCE+'">월별 원자료</a> · <a href="'+CATALOG+'">데이터 카탈로그</a> · <a href="'+TERMS+'">이용 조건</a></p></section></main></body></html>';
}
