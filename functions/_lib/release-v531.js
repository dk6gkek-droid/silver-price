import {documentRedirect} from "./index-path-v5525.js";
import {initialComparison} from "./comparison-initial-v5519.js";
import {METALS,releaseMode,normalizedPath,copperAllowed,visibleMetals} from "./release-config-v531.js";
import {isLegacyKo,applyShell} from "./brand-shell-v532.js";
import {applyInitialQuote} from "./initial-quote-v5341.js";
import {applyHomeOverview} from "./home-overview-v536.js";
import {applyCalculator,linkCalculator} from "./metal-calculator-v537.js";
import {linkInvestment} from "./metal-investment-v538.js";
import {JP_METALS,applyJpQuote} from "./jp-metals-v539.js";
import {applyJpCalculator} from "./jp-calculator-v5393.js";
import {isJpHome,isLegacyJp,applyJpNavigation,applyJpOverview} from "./jp-shell-v5395.js";
import {jpPublic,jpSitemapEntries,applyJpSeo,applyKoAlternates} from "./jp-publication-v5396.js";
const RELEASE="V54.7";
const jpSymbol=p=>/^\/ja\/[^/]+$/.test(p)&&Object.hasOwn(JP_METALS,p.slice(4))?JP_METALS[p.slice(4)]:null;
const jpComparison=p=>p==="/ja/metal-comparison";
const jpCalculator=p=>p==="/ja/metal-calculator";
const jpInvestment=p=>p==="/ja/metal-investment";
import {blockedPrivatePath,privateNotFound} from "./private-path-v5508.js";
export {blockedPrivatePath};
const assets=new Set([...METALS.map(([p])=>"/"+p),"/metal-comparison","/metal-calculator","/metal-investment"]),apis=new Set(["/api/market-quote-v526","/api/asset-history-v526","/api/gold-platinum-v529","/api/metal-comparison-v535","/api/jp-metals-v539","/api/jp-comparison-v5392","/api/jp-cache-status-v5397"]),diagnostics=new Set(["/api/copper-unit-v529r5","/api/fx-status-v529r4","/market-preview-v529r","/market-preview-v529r.js"]);
const linksFor=metals=>metals.map(([p,n])=>'<a class="chip" href="/'+p+'">'+n+' 시세 →</a>').join(" ");
const navFor=metals=>metals.map(([p,n])=>'<li><a href="/'+p+'">'+n+' 시세</a></li>').join("");
const blocked=()=>new Response("Not Found",{status:404,headers:{"Cache-Control":"private,no-store","X-Robots-Tag":"noindex, nofollow","Content-Type":"text/plain; charset=utf-8"}});
function transform(r,rw,robots){
 const h=new Headers(r.headers);h.delete("Content-Length");h.delete("ETag");h.set("Cache-Control","private,no-store");h.set("X-Silver-Release",RELEASE);
 if(robots)h.set("X-Robots-Tag",robots);else if(robots===null)h.delete("X-Robots-Tag");
 return rw.transform(new Response(r.body,{status:r.status,statusText:r.statusText,headers:h}))
}
export async function releaseRequest(c,legacy){
 const url=new URL(c.request.url),p=normalizedPath(url.pathname).replace(/^(\/ja\/(?:gold-price|platinum-price|palladium-price|metal-comparison|metal-calculator|metal-investment))\/index$/,"$1"),mode=releaseMode(c),publicJp=jpPublic(mode),asset=assets.has(p),api=apis.has(p);
 if(blockedPrivatePath(url.pathname))return privateNotFound(c.request.method);
 const redirect=documentRedirect(c.request,url,mode,asset,p==="/copper-price"&&copperAllowed(c));
 if(redirect)return redirect;
 if(p==="/release-info.json"){
  if(!["GET","HEAD"].includes(c.request.method))return blocked();
  const enabled=mode==="live"||mode==="preview",jpStatus=publicJp?"index-enabled":mode==="off"?"disabled":"qa-noindex";
  return new Response(c.request.method==="HEAD"?null:JSON.stringify({version:RELEASE,mode,homeOverview:enabled,comparison:enabled,calculator:enabled,investment:enabled,japanMetals:jpStatus,japanComparison:jpStatus,japanCalculator:jpStatus,japanInvestment:jpStatus,japanHome:publicJp?"tools-linked":"qa-tools-linked",japanPublication:publicJp?"index-enabled":"held-qa",japanAds:"disabled",japanFx:"shared-d1-with-legacy-fallback"}),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","X-Silver-Release":RELEASE}});
 }
 if((asset||api||jpSymbol(p)||jpComparison(p)||jpCalculator(p)||jpInvestment(p))&&mode==="off")return blocked();
 if(p==="/copper-price"&&!copperAllowed(c))return blocked();
 const metals=visibleMetals(c),links=linksFor(metals),nav=navFor(metals);
 if(diagnostics.has(p)&&mode!=="preview")return blocked();
 const r=await legacy(c);
 if(c.request.method==="HEAD"&&r.ok&&(jpSymbol(p)||jpComparison(p)||jpCalculator(p)||jpInvestment(p))){const h=new Headers(r.headers);if(publicJp)h.delete("X-Robots-Tag");else h.set("X-Robots-Tag","noindex, nofollow");h.set("X-Silver-Release",RELEASE);return new Response(null,{status:r.status,headers:h})}
 if(c.request.method!=="GET"||!r.ok)return r;
 if(api||diagnostics.has(p)&&p.startsWith("/api/")){
  const h=new Headers(r.headers);h.set("X-Robots-Tag","noindex, nofollow");return new Response(r.body,{status:r.status,headers:h})
 }
 if(p==="/sitemap.xml"&&mode==="live"){
  const body=await r.text(),add=[...metals,["metal-comparison","금속 수익률 비교"],["metal-calculator","금속 시세 계산기"],["metal-investment","금속 ETF·투자 방법"]].filter(([k])=>!body.includes("<loc>https://silver-today.com/"+k+"</loc>")).map(([k])=>"  <url><loc>https://silver-today.com/"+k+"</loc></url>").join("\n");
  const h=new Headers(r.headers);h.delete("Content-Length");h.delete("ETag");h.set("Cache-Control","no-cache");return new Response(body.replace("</urlset>",add+"\n"+jpSitemapEntries(body,publicJp)+"\n</urlset>"),{status:r.status,headers:h});
 }
 if(!r.headers.get("content-type")?.includes("text/html"))return r;
 if(jpInvestment(p)||jpCalculator(p)||jpComparison(p)||jpSymbol(p)){
  const rw=new HTMLRewriter();applyJpNavigation(rw,p,true,publicJp);applyJpSeo(rw,p,publicJp);
  if(jpComparison(p))await initialComparison(rw,c,"JPY");
  if(jpCalculator(p))await applyJpCalculator(rw,c);
  else if(jpSymbol(p))await applyJpQuote(rw,c,jpSymbol(p));
  return transform(r,rw,publicJp?null:"noindex, nofollow");
 }
 if((mode==="live"||mode==="preview")&&isLegacyJp(p)){
  const rw=new HTMLRewriter();applyJpNavigation(rw,p,false,publicJp);
  if(isJpHome(p))await applyJpOverview(rw,c,publicJp);
  return transform(r,rw,mode==="preview"?"noindex, nofollow":undefined);
 }
 if(asset){
  const live=mode==="live",rw=new HTMLRewriter();
  applyShell(rw,p,metals,mode,true);applyKoAlternates(rw,p,publicJp);
  // Cache-only, same content for all visitors and crawlers; fail open to original placeholders.
  await applyInitialQuote(rw,c,p);
  if(p==="/metal-comparison")await initialComparison(rw,c,"KRW");
  if(p==="/metal-calculator")await applyCalculator(rw,c);
  if(live||mode==="preview"){linkCalculator(rw,p);linkInvestment(rw,p)}
  rw.on('meta[name="robots"]',{element(e){e.setAttribute("content",live?"index,follow":"noindex,nofollow")}});
  rw.on(".pagehead .preview",{element(e){if(mode==="stage")e.setInnerContent("정식 출시 전 최종 확인 · 검색 색인 제외");else if(live)e.remove()}});
  if(mode!=="preview")rw.on(".asset-preview-link",{element(e){e.remove()}});
  if(!live)rw.on('script[data-st-live-ad="1"]',{element(e){e.remove()}});
  if(!copperAllowed(c))rw.on('a[href="/copper-price"]',{element(e){e.remove()}});
  // Hold the selected third-party historical illustration until its reuse rights are established.
  if(mode!=="preview"&&p==="/platinum-price"&&c.env?.PLATINUM_WB_APPROVED!=="1"){
   rw.on(".pt-history",{element(e){e.remove()}});
   rw.on(".pt-live",{element(e){e.setAttribute("id","comparison")}});
  }
  return transform(r,rw,live?null:"noindex, nofollow");
 }
 if((mode==="live"||mode==="preview")&&p==="/data-sources"){
  const rw=new HTMLRewriter();applyShell(rw,p,metals,mode,false);rw.on("main",{element(e){e.append('<section class="section"><h2>신규 금속 시세</h2><p>금·백금·팔라듐은 <a href="https://gold-api.com/">Gold API</a> USD/트로이온스와 <a href="https://frankfurter.dev/">Frankfurter</a> 참고환율을 사용합니다. 현재가 캐시 1시간, 과거 일별 평균 24시간 기준이며 원화 과거값은 같은 UTC 날짜의 환율만 사용합니다.</p>'+(copperAllowed(c)?'<p>구리는 <a href="https://goldprice.dev/">goldprice.dev</a> 15분 지연 USD/lb 국제 현물 참고가격을 사용합니다. 1lb=453.59237g, 현재가 캐시 15분, 최근 30일 확정 일봉 캐시 6시간 기준입니다. 국내 폐동 매입가격이 아니며 세금 및 수수료를 포함하지 않습니다.</p>':'')+'<p>캐시 갱신은 요청 시 수행하며 휴장·자료 누락·장애·호출 제한 시 최신 시세가 표시되지 않을 수 있습니다.</p><p>'+links+'</p></section>',{html:true})}});
  return transform(r,rw,mode==="preview"?"noindex, nofollow":null);
 }
 if(isLegacyKo(p)){
  const rw=new HTMLRewriter();applyShell(rw,p,mode==="live"||mode==="preview"?metals:[],mode,false);
  if((p==="/"||p==="/index")&&(mode==="live"||mode==="preview"))await applyHomeOverview(rw,c);
  if(mode==="live"||mode==="preview")linkInvestment(rw,p);
  return transform(r,rw,mode==="preview"?"noindex, nofollow":undefined);
 }
 return r
}

