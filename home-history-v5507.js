// Homepage-only price history contract. Pure module shared by SSR and browser.
const DAY=86400000, positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const iso=t=>new Date(t).toISOString().slice(0,10);
const time=v=>typeof v==="number"?(v<1e12?v*1000:v):typeof v==="string"&&/^\d+$/.test(v)?time(Number(v)):typeof v==="string"?Date.parse(v):NaN;
function day(v){
 if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}/.test(v)){
  const d=v.slice(0,10),t=Date.parse(d+"T00:00:00Z");
  if(!Number.isFinite(t)||iso(t)!==d)return null;
  if(v===d||/^\d{4}-\d{2}-\d{2}[ T]00:00:00(?:\.0+)?$/.test(v))return d;
  if(!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(v))return null;
 }else if(typeof v!=="number"&&!(typeof v==="string"&&/^\d{9,13}$/.test(v)))return null;
 const t=time(v);return Number.isFinite(t)&&t>=0&&t<253402300800000?iso(t):null;
}
const distance=(a,b)=>(Date.parse(a)-Date.parse(b))/DAY;
const fmtPct=n=>(n>0?"+":"")+n.toFixed(2)+"%";
export function homeHistory(raw,quote,now=Date.now()){
 if(!positive(quote?.xagUsd)||quote.xagUsd<0.000001||quote.xagUsd>1000000||!Number.isFinite(time(quote.updatedAt))||time(quote.updatedAt)>now+600000||now-time(quote.updatedAt)>4*DAY||!Array.isArray(raw)||raw.length>10000)return null;
 const anchor=day(quote.updatedAt);if(!anchor)return null;const first=iso(Date.parse(anchor)-370*DAY),end=iso(Date.parse(anchor)-DAY),m=new Map();
 for(const row of raw){const d=day(row?.day??row?.date??row?.timestamp??row?.time??row?.__date);if(!d)return null;if(d<first||d>end)continue;
  const v=row?.avg_price,p=typeof v==="number"?v:typeof v==="string"&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())?Number(v):NaN;
  if(!positive(p)||p<0.000001||p>1000000||m.has(d)&&m.get(d)!==p)return null;m.set(d,p)
 }
 const rows=[...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,price])=>({date,price}));
 if(!rows.length||distance(end,rows.at(-1).date)>4)return null;
 const metrics={};
 for(const n of [1,7,30,365]){
  const target=iso(Date.parse(anchor)-n*DAY),r=rows.findLast(x=>x.date<=target);
  metrics[n]=r&&distance(target,r.date)<=4?{pct:(quote.xagUsd/r.price-1)*100,date:r.date}:null;
 }
 const ranges={};for(const n of [30,90,365]){
  const from=iso(Date.parse(anchor)-n*DAY),r=rows.filter(x=>x.date>=from),count=r.length;
  const gap=count>1?Math.max(...r.slice(1).map((x,i)=>distance(x.date,r[i].date))):Infinity;
  if(count<Math.ceil(n*.60)||distance(r[0].date,from)>7||distance(end,r.at(-1).date)>4||gap>14){ranges[n]=null;continue}
  const vals=r.map(x=>x.price),low=Math.min(...vals),high=Math.max(...vals);
  ranges[n]={rows:r,from:r[0].date,to:r.at(-1).date,low,high,pct:(r.at(-1).price/r[0].price-1)*100};
 }
 return {anchor,metrics,ranges,rows,last:rows.at(-1).date,quoteUsd:quote.xagUsd};
}
export function historyScore(m){if(!m)return -1;return Object.values(m.metrics).filter(Boolean).length+5*Object.values(m.ranges).filter(Boolean).length}
export function metricText(m){return m?fmtPct(m.pct):"자료 없음"}
export function metricDate(m){return m?"비교일 "+m.date:"기준일 자료 없음"}
export function chartSvg(r){
 if(!r||r.rows.length<2)return "";
 const w=720,h=230,l=50,right=12,top=14,bottom=32,span=r.high-r.low||1,lo=r.low-span*.05,hi=r.high+span*.05;
 const x=d=>l+distance(d,r.from)/distance(r.to,r.from)*(w-l-right),y=p=>top+(hi-p)/(hi-lo)*(h-top-bottom);
 const pts=r.rows.map((q,i)=>(i&&distance(q.date,r.rows[i-1].date)>4?"M":i?"L":"M")+x(q.date).toFixed(2)+" "+y(q.price).toFixed(2)).join(" ");
 const grid=Array.from({length:4},(_,i)=>{const v=hi-(hi-lo)*i/3,at=y(v).toFixed(2);return '<line x1="'+l+'" x2="'+(w-right)+'" y1="'+at+'" y2="'+at+'" stroke="#dfe4e9"/><text x="4" y="'+(Number(at)+4)+'" font-size="12" fill="#505b67">$'+v.toFixed(1)+'</text>'}).join("");
 return '<svg viewBox="0 0 720 230" width="720" height="230" role="img" aria-label="국제 은 일별 평균 가격 '+r.from+'부터 '+r.to+'까지" xmlns="http://www.w3.org/2000/svg">'+grid+'<path d="'+pts+'" fill="none" stroke="#526b8d" stroke-width="2.5" stroke-linejoin="round"/><text x="'+l+'" y="222" font-size="12" fill="#505b67">'+r.from+'</text><text x="708" y="222" text-anchor="end" font-size="12" fill="#505b67">'+r.to+'</text></svg>';
}
export function rangeSummary(r){return r?{change:fmtPct(r.pct),detail:"일별 평균 저가 $"+r.low.toFixed(2)+" · 고가 $"+r.high.toFixed(2)+" · "+r.from+" ~ "+r.to}:null}
