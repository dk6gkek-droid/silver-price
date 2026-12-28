// Region-local summary only. Never fetch a provider while rendering HTML.
const DAY=86400000, symbols=["XAG","XAU","XPT","XPD"];
const key=(c,currency)=>new Request(new URL("/_internal/compare-5519-"+currency,c.request.url));
export function summaryFor(d,currency,now=Date.now()){
 const end=new Date(now-DAY).toISOString().slice(0,10);
 const age=now-Date.parse(d?.generatedAt);
 if(!["KRW","JPY"].includes(currency)||d?.currency!==currency||d.days!==365||
    d.state!=="complete"||!d.period?.complete||d.requestedTo!==end||
    d.period.actualTo>end||!Number.isFinite(Date.parse(d.period.actualTo))||Date.parse(end)-Date.parse(d.period.actualTo)>3*DAY||!Number.isFinite(Date.parse(d.period.actualFrom))||Math.abs(Date.parse(d.period.actualFrom)-Date.parse(end)+364*DAY)>3*DAY||
    !(age>=0&&age<900000)||d.assets?.length!==4||d.fxSaved||d.statuses?.some(s=>s.saved))return null;
 const rows=symbols.map(symbol=>d.assets.find(a=>a.symbol===symbol)?.stats);
 if(!rows.every(s=>Number.isFinite(s?.returnPct)&&s.returnPct>-100&&Number.isFinite(s.mddPct)&&s.mddPct<=0&&s.mddPct>-100))return null;
 const jp=currency==="JPY",names=jp?["銀","金","プラチナ","パラジウム"]:["은","금","백금","팔라듐"];
 const lines=rows.map((s,i)=>names[i]+" "+s.returnPct.toFixed(2)+"% / "+s.mddPct.toFixed(2)+"%");
 return (jp?"直近1年の保存値（騰落率 / 最大下落率）":"최근 1년 저장 분석 (수익률 / 최대낙폭) ")+currency+" · "+d.period.actualFrom+" ~ "+d.period.actualTo+" UTC · "+lines.join(" · ");
}
export function rememberComparison(c,d){
 try{
  if(!summaryFor(d,d.currency)||!c.waitUntil)return;
  const {currency,days,state,generatedAt,requestedTo,period,assets}=d;
  const response=Response.json({currency,days,state,generatedAt,requestedTo,period,assets},{headers:{"Cache-Control":"public,max-age=900"}});
  c.waitUntil(caches.default.put(key(c,currency),response).catch(()=>{}));
 }catch{} // Cache availability must not change the API response.
}
export async function initialComparison(rw,c,currency){
 try{
  if(c.request.method!=="GET")return;
  const hit=await caches.default.match(key(c,currency));
  if(!hit)return;
  const text=summaryFor(await hit.json(),currency);
  if(text)rw.on("#mc-initial",{element(e){e.removeAttribute("hidden");e.setInnerContent(text)}});
 }catch{} // The client loads the same default period on a miss.
}
