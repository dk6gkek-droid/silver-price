// Reject legacy/local cached analysis that did not pass V54.7 period validation.
(function(root){
 const DAY=86400000,validDay=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s;
 const finite=n=>typeof n==="number"&&Number.isFinite(n);
 function valid(d,now=Date.now()){
  const t=Date.parse(d?.generatedAt||"");
  return d?.version==="v547"&&Number.isFinite(t)&&t<=now+600000&&now-t<=14*DAY&&[5,10,20].every(y=>{
   const m=d.metrics?.[y],p=m?.period,s=d.seriesByYears?.[y];
   return p?.complete===true&&validDay(p.actualFrom)&&validDay(p.actualTo)&&p.actualFrom<p.actualTo&&finite(m.silverReturn)&&finite(m.goldReturn)&&
   ["silverMdd","goldMdd"].every(k=>finite(m[k]?.value)&&m[k].value<=0&&m[k].value>-100&&validDay(m[k].peakDate)&&validDay(m[k].troughDate))&&
   Array.isArray(s)&&s.length>=2&&s[0].date===p.actualFrom&&s.at(-1).date===p.actualTo;
  })&&Array.isArray(d.cycles);
 }
 const status=(d,saved=false)=>(saved||d.finalCache==="stale"?"최근 저장 분석":"장기 분석")+" · 계산 기준 "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" (한국시간) · 공통 관측 마지막 날짜 "+d.metrics[20].period.actualTo;
 const rowLabel=(y,m)=>y+"년<br><small>"+m.period.actualFrom+" ~ "+m.period.actualTo+"</small>";
 root.STLongterm={valid,status,rowLabel};
})(window);
