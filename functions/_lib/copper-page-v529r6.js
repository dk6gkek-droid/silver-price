// R7 authenticated copper display only. Preview; no public data endpoint.
import {previewHost,getPreviewFx} from "./preview-data-v529r.js";
import {DAY,isoDay,fxMap} from "./multi-asset-v526.js";
import {copperSpot,copperKrw,copperBars} from "./copper-unit-v529r5.js";
const jobs=new Map(),base="https://api.goldprice.dev",good=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
async function read(k){try{return await (await caches.default.match(k))?.json()||null}catch{return null}}
async function write(k,d,ttl){try{await caches.default.put(k,Response.json(d,{headers:{"Cache-Control":"public,max-age="+ttl}}))}catch{}}
async function upstream(path,env){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
 try{const headers={Accept:"application/json"};if(!env?.GOLDPRICE_DEV_KEY)throw Object.assign(Error("missing_key"),{status:401});headers.Authorization="Bearer "+env.GOLDPRICE_DEV_KEY.trim();
 const r=await fetch(base+path,{headers,signal:c.signal,redirect:"manual"});if(!r.ok)throw Object.assign(Error("http"),{status:r.status});
 const body=await r.text();if(body.length>65536)throw Error("size");return JSON.parse(body)}finally{clearTimeout(timer)}
}
async function cached(host,name,ttl,load,valid){
 const id=host+"|"+name,k=new Request("https://"+host+"/__edgecache/copper-r7-auth-"+name),now=Date.now();
 if(jobs.has(id))return jobs.get(id);
 const job=(async()=>{const old=await read(k);if(old?.until>now)return {state:old.state,data:valid(old.data)?old.data:null,http:old.http??null};
 await write(k,{until:now+600000,state:"pending",data:null},600);
 let result;try{const data=await load();if(!valid(data))throw Error("schema");result={data,state:"ok",http:200,until:Date.now()+ttl*1000}}
 catch(e){result={data:null,http:Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:null,state:e.status===429?"rate_limited":[401,403].includes(e.status)?"access_required":"unavailable",until:Date.now()+(e.status===429?3600:600)*1000}}
 await write(k,result,Math.max(1,Math.ceil((result.until-Date.now())/1000)));return result})();
 jobs.set(id,job);try{return await job}finally{jobs.delete(id)}
}
export async function loadCopper(context,now=Date.now()){
 const host=previewHost(context);if(!host)return null;
 const from=isoDay(now-30*DAY),to=isoDay(now-DAY),sevenFrom=isoDay(now-7*DAY);
 if(!context.env?.GOLDPRICE_DEV_KEY?.trim())return {spot:null,spotState:"access_required",historyState:"access_required",spotHttp:null,historyHttp:null,krw:null,fx:null,rows:[],from,to,sevenFrom,keyConfigured:false};
 const spot=await cached(host,"spot",900,async()=>copperSpot(await upstream("/v1/spot/HG-USD-SPOT",context.env),Date.now()),d=>good(d?.usdPerLb)&&d.delayMinutes===15&&Date.parse(d.updatedAt)<=Date.now()+60000&&Date.now()-Date.parse(d.updatedAt)<=3600000);
 const history=["rate_limited","access_required"].includes(spot.state)?{data:null,state:"skipped",http:null}:await cached(host,"history-"+to,21600,async()=>copperBars(await upstream("/v1/bars?"+new URLSearchParams({symbol:"HG-USD-SPOT",interval:"1d",from,to,limit:"32"}),context.env),from,to,32),d=>Array.isArray(d)&&d.length>=2&&d.length<=30&&d.every((r,i)=>good(r.usdPerLb)&&r.date>=from&&r.date<=to&&(!i||d[i-1].date<r.date)));
 let fx=null;try{if(spot.data||history.data)fx=await getPreviewFx(context)}catch{}
 const rates=fxMap(fx?.rows),last=[...rates].filter(([d])=>d<=isoDay(now)&&Date.parse(d)>=now-7*DAY).sort((a,b)=>a[0].localeCompare(b[0])).at(-1),use=fx?.state!=="stale"&&last;
 const rows=(history.data||[]).map(r=>({...r,krwPerKg:fx?.state!=="stale"&&rates.has(r.date)?copperKrw(r.usdPerLb,rates.get(r.date)).perKg:null}));
 return {keyConfigured:true,spotHttp:spot.http??null,historyHttp:history.http??null,spot:spot.data,spotState:spot.state,historyState:history.state,krw:spot.data&&use?copperKrw(spot.data.usdPerLb,last[1]):null,fx:use?{date:last[0],rate:last[1]}:null,rows,from,to,sevenFrom};
}
const won=n=>good(n)?Math.round(n).toLocaleString("ko-KR")+"원":"—",usd=n=>good(n)?"$"+n.toFixed(4):"—";
const msg=s=>s==="rate_limited"?"호출 한도 도달":s==="access_required"?"무료 API 키 또는 접근 권한 확인 필요":s==="pending"?"갱신 중":s==="skipped"?"현재가 인증 또는 한도 확인 필요":"조회 불가";
export function chart(rows,from,to,c){
 const val=r=>c==="KRW"?r.krwPerKg:r.usdPerLb,fmt=c==="KRW"?won:usd,p=rows.filter(r=>r.date>=from&&r.date<=to&&good(val(r)));
 if(p.length<2)return '<p class="cu-empty">표시할 관측값이 부족합니다.</p>';
 const lo=Math.min(...p.map(val)),hi=Math.max(...p.map(val)),pad=hi===lo?lo*.01:(hi-lo)*.12,min=Math.max(0,lo-pad),max=hi+pad,span=Math.max(DAY,Date.parse(to)-Date.parse(from));
 const x=r=>86+(Date.parse(r.date)-Date.parse(from))/span*536,y=r=>20+(max-val(r))/(max-min)*160;
 const path=p.map((r,i)=>(i?"L":"M")+x(r).toFixed(2)+" "+y(r).toFixed(2)).join(" "),first=p[0],last=p.at(-1),pct=(val(last)/val(first)-1)*100;
 const grid=[max,(max+min)/2,min].map((v,i)=>'<line x1="86" y1="'+(20+i*80)+'" x2="622" y2="'+(20+i*80)+'" stroke="#ddd"/><text x="79" y="'+(24+i*80)+'" text-anchor="end">'+fmt(v)+'</text>').join("");
 const dots=p.map(r=>'<circle cx="'+x(r).toFixed(2)+'" cy="'+y(r).toFixed(2)+'" r="3" fill="#a45a30"><title>'+r.date+' '+fmt(val(r))+'</title></circle>').join("");
 return '<p class="cu-chart-meta">마지막 '+fmt(val(last))+' · 관측 구간 변화 '+(pct>=0?"+":"")+pct.toFixed(2)+'% · '+p.length+'개 관측</p><svg class="cu-chart-svg" viewBox="0 0 650 215" role="img" aria-label="'+(c==="KRW"?"원/kg":"USD/lb")+' 구리 일별 종가 차트" xmlns="http://www.w3.org/2000/svg">'+grid+'<path d="'+path+'" fill="none" stroke="#a45a30" stroke-width="2.5"/>'+dots+'<text x="86" y="204">'+from.slice(5)+'</text><text x="622" y="204" text-anchor="end">'+to.slice(5)+'</text></svg><p class="muted">실제 관측 '+first.date+' ~ '+last.date+' · 관측일 사이를 연결하며 휴장·누락일 가격은 생성하지 않습니다.</p>';
}
export function display(d){
 const s=d?.spot,k=d?.krw,fx=d?.fx;
 const quote='<div class="quote-title"><span>국제 구리 현물 참고가격</span><span role="status">'+(s?"15분 지연":msg(d?.spotState))+'</span></div><div class="cu-main-value">'+(s?usd(s.usdPerLb)+' <small>/lb</small>':"현재가 조회 불가")+'</div><p>국제 현물 참고가격으로 국내 폐동 매입가나 거래소 공식 결제가격이 아닙니다.</p><dl class="cu-weights cu-weights-r6"><div><dt>원/g</dt><dd>'+won(k?.perGram)+'</dd></div><div><dt>원/kg</dt><dd>'+won(k?.perKg)+'</dd></div><div><dt>원/톤</dt><dd>'+won(k?.perTonne)+'</dd></div></dl><p class="muted">'+(s?"시세 기준 "+new Date(s.updatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false})+" (한국시간). ":"")+(fx?"USD/KRW "+fx.rate.toFixed(2)+" · 환율 기준 "+fx.date:"원화 환산은 유효한 환율 확보 시 표시")+'</p><p class="muted">출처: <a href="https://goldprice.dev">goldprice.dev</a> · 환율: <a href="https://frankfurter.dev">Frankfurter</a> · 세금·수수료 제외</p>';
 const panels=[7,30].flatMap(n=>["USD","KRW"].map(c=>'<section id="cu-panel-'+n+'-'+c+'" data-cu-panel'+(n===30&&c==="USD"?"":" hidden")+'><h3>최근 '+n+'일 · '+(c==="USD"?"USD/lb":"원/kg")+'</h3>'+(d?.rows?.length?chart(d.rows,n===7?d.sevenFrom:d.from,d.to,c):'<p class="cu-empty">'+msg(d?.historyState)+'</p>')+'</section>')).join("");
 return {quote,panels};
}
export async function renderCopper(context,response){
 if(!previewHost(context)||!response.ok||!response.headers.get("content-type")?.includes("text/html"))return response;
 try{const d=await loadCopper(context),v=display(d),rw=new HTMLRewriter();
 rw.on("#cu-live",{element(e){e.setInnerContent(v.quote,{html:true})}});
 rw.on("#cu-chart-panels",{element(e){e.setInnerContent(v.panels,{html:true})}});
 rw.on("#cu-market-state",{element(e){e.setAttribute("data-version","v529r7");e.setAttribute("data-spot",d.spotState);e.setAttribute("data-history",d.historyState);e.setAttribute("data-rows",String(d.rows.length));e.setAttribute("data-krw",d.krw?"yes":"no")}});
 const h=new Headers(response.headers);h.set("Cache-Control","private,no-store");h.delete("ETag");h.delete("Content-Length");h.set("X-Robots-Tag","noindex, nofollow");
 return rw.transform(new Response(response.body,{status:response.status,statusText:response.statusText,headers:h}))}catch{return response}
}
