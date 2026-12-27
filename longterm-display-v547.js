// V55.0-04: only display long-term results after verifying the same rules as V54.7 server.
(function(root){
 "use strict";
 const DAY=86400000,validDay=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;
 const finite=n=>typeof n==="number"&&Number.isFinite(n),pos=n=>finite(n)&&n>0;
 const diff=(a,b)=>(Date.parse(a)-Date.parse(b))/DAY;
 const isoDay=t=>new Date(t).toISOString().slice(0,10);
 const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<1e-6;
 const cycles=[["2004-2006","2004-06-30","2006-06-29"],["2015-2018","2015-12-17","2018-12-20"],["2022-2023","2022-03-17","2023-07-27"]];
 function periodOK(p){
  return !!p&&p.complete===true&&[p.requestedFrom,p.requestedTo,p.actualFrom,p.actualTo].every(validDay)&&p.requestedFrom<=p.actualFrom&&p.actualFrom<p.actualTo&&p.actualTo<=p.requestedTo&&
   Number.isInteger(p.observations)&&p.observations>=Math.ceil((diff(p.requestedTo,p.requestedFrom)+1)*.60)&&p.observations<=diff(p.actualTo,p.actualFrom)+1&&
   diff(p.actualFrom,p.requestedFrom)<=7&&diff(p.requestedTo,p.actualTo)<=7&&Number.isInteger(p.maxGapDays)&&p.maxGapDays>=1&&p.maxGapDays<=14;
 }
 function mddOK(m,p){
  return !!m&&finite(m.value)&&m.value<=0&&m.value>-100&&validDay(m.peakDate)&&validDay(m.troughDate)&&p.actualFrom<=m.peakDate&&m.peakDate<=m.troughDate&&m.troughDate<=p.actualTo&&pos(m.peakPrice)&&pos(m.troughPrice)&&Math.abs((m.troughPrice/m.peakPrice-1)*100-m.value)<1e-7;
 }
 function seriesOK(a,p,keys){
  return Array.isArray(a)&&a.length>=2&&a.length<=10000&&a[0]?.date===p.actualFrom&&a.at(-1)?.date===p.actualTo&&keys.every(k=>finite(a[0][k])&&Math.abs(a[0][k]-100)<1e-7)&&
   a.every((r,i)=>r&&validDay(r.date)&&(!i||a[i-1].date<r.date)&&keys.every(k=>pos(r[k])));
 }
 function valid(d,now=Date.now()){
  const t=Date.parse(d?.generatedAt||"");
  if(d?.version!=="v547"||typeof d.generatedAt!=="string"||!Number.isFinite(t)||t>now+600000||now-t>14*DAY||!Array.isArray(d.cycles)||d.cycles.length!==cycles.length)return false;
  const to=isoDay(t-DAY);
  for(const y of [5,10,20]){
   const m=d.metrics?.[y],p=m?.period,s=d.seriesByYears?.[y],from=isoDay(Date.parse(to)-(Math.round(y*365.25)-1)*DAY);
   if(!periodOK(p)||p.requestedFrom!==from||p.requestedTo!==to||!finite(m.silverReturn)||!finite(m.goldReturn)||!mddOK(m.silverMdd,p)||!mddOK(m.goldMdd,p)||!seriesOK(s,p,["silverIndex","goldIndex"])||!near(s.at(-1).silverIndex-100,m.silverReturn)||!near(s.at(-1).goldIndex-100,m.goldReturn))return false;
  }
  if(JSON.stringify(d.comparison)!==JSON.stringify(d.seriesByYears[20]))return false;
  return cycles.every(([id,start,end],i)=>{
   const c=d.cycles[i];if(c?.id!==id||c.start!==start||c.end!==end)return false;
   if(c.period===null)return c.silver===null&&c.gold===null;
   const p=c.period;if(!periodOK(p)||p.requestedFrom!==start||p.requestedTo!==end)return false;
   return ["silver","gold"].every(k=>{const x=c[k];return x&&x.start?.date===p.actualFrom&&x.end?.date===p.actualTo&&pos(x.start.price)&&pos(x.end.price)&&finite(x.change)&&near((x.end.price/x.start.price-1)*100,x.change)&&seriesOK(x.series,p,["index"])&&near(x.series.at(-1).index-100,x.change)});
  });
 }
 function coverage(p){return periodOK(p)?p.observations.toLocaleString("ko-KR")+"개 공통 관측일 ("+(100*p.observations/(diff(p.requestedTo,p.requestedFrom)+1)).toFixed(1)+"%) · 최대 공백 "+p.maxGapDays+"일":""}
 const status=(d,saved=false)=>(saved||d.finalCache==="stale"?"최근 저장 분석":"장기 분석")+" · 계산 기준 "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" (한국시간) · 공통 관측 마지막 날짜 "+d.metrics[20].period.actualTo;
 const rowLabel=(y,m)=>[5,10,20].includes(y)&&periodOK(m?.period)?y+"년<br><small>"+m.period.actualFrom+" ~ "+m.period.actualTo+"<br>"+coverage(m.period)+"</small>":"자료 확인 불가";
 const cycleEvidence=c=>periodOK(c?.period)?c.period.actualFrom+" ~ "+c.period.actualTo+" · "+coverage(c.period):"공통 관측 범위 확인 불가";
 root.STLongterm={valid,status,rowLabel,cycleEvidence};
})(window);
