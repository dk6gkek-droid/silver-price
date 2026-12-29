// Original analysis of paired UTC daily average reference prices, never intraday or year-end closes.
import {readHomeHistorySnapshot} from "./home-history-cache-v5510.js";
import {releaseMode} from "./release-config-v531.js";
import {DAY,dayKey,isoDay,positive} from "./multi-asset-v526.js";
import {normalizeHistory} from "./longterm-quality-v547.js";
export const YEARS=[1,5,10,20];
const maxAge=14*DAY, validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&dayKey(d)===d;
const diff=(a,b)=>(Date.parse(a)-Date.parse(b))/DAY;
const dates=(y,now)=>{const to=isoDay(now-DAY);return {from:isoDay(Date.parse(to)-(Math.round(y*365.25)-1)*DAY),to}};
const good=v=>positive(v)&&v<=1e8;
function range(rows,y,now){
 const {from,to}=dates(y,now),r=rows.filter(x=>x.date>=from&&x.date<=to);
 if(r.length<2)return null;
 const first=r[0],last=r.at(-1),gap=Math.max(...r.slice(1).map((x,i)=>diff(x.date,r[i].date))),expected=diff(to,from)+1;
 if(r.length<Math.ceil(expected*.60)||diff(first.date,from)>7||diff(to,last.date)>7||gap>14)return null;
 const v=r.map(x=>x.ratio).sort((a,b)=>a-b),mid=Math.floor(v.length/2),median=v.length%2?v[mid]:(v[mid-1]+v[mid])/2;
 const months=new Map();for(const row of r)months.set(row.date.slice(0,7),row);
 const plot=y===1?r:[first,...[...months.values()].filter(x=>x.date!==first.date)];
 return {years:y,from,to,actualFrom:first.date,actualTo:last.date,observations:r.length,expected,maxGapDays:gap,
  latest:last.ratio,first:first.ratio,min:v[0],max:v.at(-1),mean:Math.min(v.at(-1),Math.max(v[0],v.reduce((a,b)=>a+b,0)/v.length)),median,atOrBelow:v.filter(x=>x<=last.ratio).length,
  chart:plot,sampling:y===1?"daily":"last_common_day_of_month"};
}
export function buildRatio(silver,gold,now=Date.now()){
 const m=new Map(gold.rows.map(x=>[x.date,x.price]));
 const rows=silver.rows.filter(x=>m.has(x.date)).map(x=>({date:x.date,ratio:m.get(x.date)/x.price}));
 if(!rows.every(x=>validDate(x.date)&&good(x.ratio)))return null;
 const ranges=Object.fromEntries(YEARS.map(y=>[y,range(rows,y,now)]));
 const d={version:"v5513",generatedAt:new Date(now).toISOString(),ranges};
 return validRatio(d,now)?d:null;
}
function validRange(r,y,t){
 if(!r||r.years!==y)return false;
 const {from,to}=dates(y,t),expected=diff(to,from)+1;
 if(r.from!==from||r.to!==to||!validDate(r.actualFrom)||!validDate(r.actualTo)||r.actualFrom<from||r.actualTo>to||r.actualFrom>=r.actualTo||diff(r.actualFrom,from)>7||diff(to,r.actualTo)>7)return false;
 if(r.expected!==expected||!Number.isInteger(r.observations)||r.observations<Math.ceil(expected*.60)||r.observations>diff(r.actualTo,r.actualFrom)+1||!Number.isInteger(r.maxGapDays)||r.maxGapDays<1||r.maxGapDays>14)return false;
 if(![r.latest,r.first,r.min,r.max,r.mean,r.median].every(good)||r.min>r.max||[r.latest,r.first,r.mean,r.median].some(v=>v<r.min||v>r.max)||!Number.isInteger(r.atOrBelow)||r.atOrBelow<1||r.atOrBelow>r.observations)return false;
 const a=r.chart;if(!Array.isArray(a)||a.length<2||a.length>(y===1?r.observations:12*y+2)||r.sampling!==(y===1?"daily":"last_common_day_of_month"))return false;
 if(a[0]?.date!==r.actualFrom||a.at(-1)?.date!==r.actualTo||a[0]?.ratio!==r.first||a.at(-1)?.ratio!==r.latest)return false;
 if(!a.every((x,i)=>validDate(x.date)&&good(x.ratio)&&x.ratio>=r.min&&x.ratio<=r.max&&(!i||a[i-1].date<x.date)))return false;
 if(y===1&&a.length!==r.observations)return false;
 return true;
}
export function validRatio(d,now=Date.now()){
 const t=typeof d?.generatedAt==="string"?Date.parse(d.generatedAt):NaN;
 if(d?.version!=="v5513"||!Number.isFinite(t)||t>now+600000||now-t>maxAge||!d.ranges||!d.ranges[1])return false;
 return YEARS.every(y=>d.ranges[y]===null||validRange(d.ranges[y],y,t));
}
const fmt=n=>n.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2});
const rangeText=r=>r.actualFrom+" ~ "+r.actualTo+" UTC · 공통 관측 "+r.observations.toLocaleString("ko-KR")+"일 · 달력일 대비 "+(100*r.observations/r.expected).toFixed(1)+"% · 최대 공백 "+r.maxGapDays+"일";
export function ratioSvg(r){
 const w=720,h=230,l=52,right=12,top=14,bottom=32,a=r.chart;
 const span=r.max-r.min||Math.max(r.max*.02,1),lo=Math.max(0,r.min-span*.05),hi=r.max+span*.05;
 const x=d=>l+diff(d,r.actualFrom)/diff(r.actualTo,r.actualFrom)*(w-l-right),y=v=>top+(hi-v)/(hi-lo)*(h-top-bottom);
 const points=a.map((q,i)=>(!i||diff(q.date,a[i-1].date)>(r.years===1?4:50)?"M":"L")+x(q.date).toFixed(2)+" "+y(q.ratio).toFixed(2)).join(" ");
 const grid=Array.from({length:4},(_,i)=>{const v=hi-(hi-lo)*i/3,at=y(v).toFixed(2);return '<line x1="52" x2="708" y1="'+at+'" y2="'+at+'" stroke="#dfe4e9"/><text x="4" y="'+(Number(at)+4)+'" font-size="12" fill="#505b67">'+v.toFixed(1)+'</text>'}).join("");
 return '<svg viewBox="0 0 720 230" width="720" height="230" style="max-width:100%;height:auto" role="img" aria-label="금은비 '+r.actualFrom+'부터 '+r.actualTo+'까지 '+(r.years===1?"일별":"월별 마지막 공통 관측값")+'" xmlns="http://www.w3.org/2000/svg">'+grid+'<path d="'+points+'" fill="none" stroke="#526b8d" stroke-width="2.5"/><text x="52" y="222" font-size="12" fill="#505b67">'+r.actualFrom+'</text><text x="708" y="222" text-anchor="end" font-size="12" fill="#505b67">'+r.actualTo+'</text></svg>';
}
export function ratioHTML(d,detail=false,now=Date.now()){
 if(!validRatio(d,now))return "";
 const r=d.ranges[1],line='<p><strong>마지막 공통 관측일 금은비 '+fmt(r.latest)+'배</strong> · '+r.actualTo+' UTC</p><p class="muted">1년 중앙값 '+fmt(r.median)+'배 · 최저 '+fmt(r.min)+'배 · 최고 '+fmt(r.max)+'배</p>';
 const details=detail?'<div class="table-wrap table-wide" tabindex="0" role="region" aria-label="금은비 기간별 통계"><table><thead><tr><th scope="col">기간</th><th scope="col">평균</th><th scope="col">중앙값</th><th scope="col">최저~최고</th><th scope="col">마지막 값 이하 관측 비중</th></tr></thead><tbody>'+YEARS.map(y=>{const p=d.ranges[y];return p?'<tr><th scope="row">'+y+'년<br><small>'+rangeText(p)+'</small></th><td>'+fmt(p.mean)+'배</td><td>'+fmt(p.median)+'배</td><td>'+fmt(p.min)+'~'+fmt(p.max)+'배</td><td>'+(100*p.atOrBelow/p.observations).toFixed(1)+'%</td></tr>':'<tr><th scope="row">'+y+'년</th><td colspan="4">검증된 기간 자료 없음</td></tr>'}).join("")+'</tbody></table></div><p>마지막 값 이하 관측 비중은 전체 공통 관측일 중 금은비가 마지막 값 이하였던 날의 비율입니다. 투자 전망이나 매매 신호가 아닙니다.</p>'+YEARS.slice(1).filter(y=>d.ranges[y]).map(y=>'<details><summary>'+y+'년 금은비 추이 보기</summary>'+ratioSvg(d.ranges[y])+'<p class="muted">'+rangeText(d.ranges[y])+' · 각 월의 마지막 공통 관측일 표본, 통계는 일별 전체 관측값 기준</p></details>').join(""):'<p><a href="/wall-street-indicators#ratio">1·5·10·20년 기간별 통계와 해석 →</a></p>';
 return '<div class="ratio-chart-card">'+line+ratioSvg(r)+'<p class="muted">'+rangeText(r)+' · 계산시각 '+new Date(d.generatedAt).toISOString().slice(0,16).replace("T"," ")+' UTC · 최근 저장 분석</p>'+details+'<p class="source">Gold API 일별 평균가격 · 금(XAU/USD) ÷ 은(XAG/USD), Silver Today 자체 계산. 실시간 체결가나 연말 종가가 아닙니다. <a href="/data-sources#history">검증 방법</a></p></div>';
}
// Initial HTML fallback from already validated, same-host raw history only. No provider calls or writes.
export async function readRatio(c,longterm,now=Date.now()){
 if(validRatio(longterm?.ratioV5513,now))return longterm.ratioV5513;
 if(new URL(c.request.url).hostname!=="silver-today.com")return null;
 const load=async s=>{for(const k of ["raw-"+s+"-v547","raw-"+s+"-8500-v36"]){try{
  const res=await caches.default.match(new Request("https://silver-today.com/__edgecache/"+k));if(!res)continue;
  const text=await res.text();if(text.length>4000000)continue;const p=JSON.parse(text),t=Date.parse(p?.fetchedAt);
  if(p?.symbol!=null&&p.symbol!==s||!Number.isFinite(t)||t>now+600000||now-t>2*DAY||!Array.isArray(p.rows)||p.rows.length>10000)continue;
  const {from,to}=dates(20,now);return normalizeHistory(p.rows,from,to);
 }catch{}}return null};
 const [s,g]=await Promise.all([load("XAG"),load("XAU")]);
 const direct=s&&g&&buildRatio(s,g,now);
 if(direct||releaseMode(c)!=="live")return direct||null;
 // Cold region: use the shared daily means, without claiming longer coverage.
 try{
  const [silver,row]=await Promise.all([
   readHomeHistorySnapshot(c,now),
   c.env.COPPER_DB.prepare("SELECT payload FROM metal_cache_v531 WHERE resource=?1").bind("history-XAU").first()
  ]);
  const {from,to}=dates(1,now);
  const normalize=(raw,id)=>{
   const t=Date.parse(raw?.fetchedAt);
   if(raw?.symbol!==id||!Number.isFinite(t)||t>now+600000||now-t>2*DAY||
      !Array.isArray(raw.rows)||raw.rows.length>10000)return null;
   return normalizeHistory(raw.rows,from,to);
  };
  const a=s||normalize(silver,"XAG"),b=g||normalize(row?.payload?.length<=1200000?JSON.parse(row.payload):null,"XAU");
  return a&&b?buildRatio(a,b,now):null;
 }catch{return null}
}
