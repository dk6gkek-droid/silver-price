import {readSnapshot} from "./silver-snapshot-v547.js";
// V53.6 home market overview: read existing snapshots only; never fetch or write on page view.
import {DAY,parseQuote,parseFx,quoteView,positive} from "./multi-asset-v526.js";
import {snapshotFromRows} from "./initial-quote-v5341.js";
export const HOME_METALS=Object.freeze([["XAG","은","#today"],["XAU","금","/gold-price"],["XPT","백금","/platinum-price"],["XPD","팔라듐","/palladium-price"]]);
const recent=(t,now)=>typeof t==="string"&&Number.isFinite(Date.parse(t))&&Date.parse(t)<=now+600000&&now-Date.parse(t)<=2*DAY;
export function silverSnapshot(d,now=Date.now()){
 if(!recent(d?.fetchedAt,now))return null;
 try{
  const q=parseQuote("XAG",{symbol:"XAG",price:d.xagUsd,updatedAt:d.updatedAt},now);
  let fx=null;try{fx=parseFx({base:"USD",quote:"KRW",rate:d.usdKrw,date:d.fxDate},now)}catch{}
  return {version:"v526",...quoteView(q,fx),dataStatus:{quote:"saved",quoteFetchedAt:d.fetchedAt,fx:fx?"saved":"unavailable",fxFetchedAt:fx?d.fetchedAt:null}};
 }catch{return null}
}
export async function readHomeSnapshots(c,now=Date.now()){
 const [rows,silver]=await Promise.all([
  (async()=>{try{const r=await c.env.COPPER_DB.prepare("SELECT resource,payload FROM metal_cache_v531 WHERE resource IN (?1,?2,?3,?4)").bind("spot-XAU","spot-XPT","spot-XPD","fx-usd-krw").all();return r?.results||[]}catch{return []}})(),
  readSnapshot(c,"current")
 ]);
 return Object.fromEntries(HOME_METALS.map(([s])=>[s,s==="XAG"?silverSnapshot(silver,now):snapshotFromRows(s,rows,now)]));
}
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const won=n=>positive(n)?Math.round(n).toLocaleString("ko-KR")+"원":"—";
const usd=n=>positive(n)?"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
const fxWon=n=>n.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2})+"원";
const stamp=d=>new Date(d).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
export function overviewHTML(snapshots,now=Date.now()){
 const cards=HOME_METALS.map(([s,n,p])=>{
  const d=snapshots[s],old=d&&now-Date.parse(d.updatedAt)>=3*3600000,status=d?((now-Date.parse(d.updatedAt)>DAY?"24시간 초과 · ":"")+(d.krw?"최근 저장 시세":"최근 저장 시세 · 환율 확인 필요")):"저장 시세 없음";
  return '<article class="hm-card hm-'+s+'" data-hm-symbol="'+s+'" data-hm-snapshot="'+esc(JSON.stringify(d||null))+'"><div class="hm-card-head"><h3><a href="'+p+'">'+n+' 시세</a></h3><span>'+s+'</span></div><p class="hm-label">1돈 · 3.75g</p><strong data-hm="don" class="hm-price">'+won(d?.krw?.perDon)+'</strong><dl><div><dt>1g</dt><dd data-hm="gram">'+won(d?.krw?.perGram)+'</dd></div><div><dt>국제 / oz</dt><dd data-hm="usd">'+usd(d?.priceUsd)+'</dd></div></dl><p class="hm-time" data-hm="time">'+(d?esc("가격 "+stamp(d.updatedAt)+" (KST)"+(d.fx?" · 참고환율 "+fxWon(d.fx.usdKrw)+" ("+d.fx.date+")":"")):"가격 기준시각 미확인")+'</p><span class="hm-age" data-hm="age"'+(old?"":" hidden")+'>오래된 값 · 3시간 이상</span><p class="hm-status" data-hm="status">'+status+'</p></article>';
 }).join("");
 return '<section class="section hm-overview" id="home-metal-overview" aria-labelledby="hm-title"><div class="hm-heading"><div><h2 id="hm-title">오늘 금·은·백금·팔라듐 시세</h2><p>각 금속의 개별 기준시각 참고가격</p></div><button type="button" id="hm-refresh">시세 다시 확인</button></div><p class="hm-note hm-time-warning"><strong>동일 시점 가격이 아닙니다.</strong> 각 금속의 가격 시각과 환율 기준일을 확인하세요. 가격 기준시각이 3시간 이상 지난 금속은 별도 표시합니다. 휴장 중에도 표시될 수 있습니다.</p><div class="hm-grid">'+cards+'</div><p class="hm-note" id="hm-state" role="status">최근 저장된 값이며 금속별 기준시각과 환율 기준일은 다를 수 있습니다. 저장값이 없는 경우 다시 확인을 눌러 주세요.</p><p class="hm-note">국제 가격 × USD/KRW 참고환율 · 1트로이온스 = 31.1034768g · 세금·공임·판매마진 제외. <a href="/data-sources">Gold API · Frankfurter 출처</a></p><a class="hm-compare" href="/metal-comparison"><span><strong>네 금속의 수익률도 비교해 볼까요?</strong><small>같은 기간·통화 기준 가격 변화, 최대낙폭, 100만원 평가액</small></span><b aria-hidden="true">→</b></a><a class="hm-compare" href="/metal-calculator"><span><strong>금속 시세 계산기</strong><small>금·은·백금·팔라듐 무게와 순도별 가격 계산</small></span><b aria-hidden="true">→</b></a><a class="hm-compare" href="/metal-investment"><span><strong>금속 ETF·투자 방법 비교</strong><small>실물·국내외 ETF 구조와 비용·세금</small></span><b aria-hidden="true">→</b></a></section>';
}
export async function applyHomeOverview(rw,c){
 let snapshots={};try{snapshots=await readHomeSnapshots(c)}catch{}
 const html=overviewHTML(snapshots);
 rw.on("head",{element(e){e.append('<link rel="stylesheet" href="/home-metals-v536.css?v=5532"><script defer src="/home-metals-v536.js?v=55361"></script>',{html:true})}});
 rw.on("#home-metal-anchor",{element(e){e.replace(html,{html:true})}});
 return rw;
}
