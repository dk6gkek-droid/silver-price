// V53.9.5: common Japanese navigation and cache-only homepage overview.
import {readJpCalculator} from "./jp-calculator-v5393.js";
export const JP_NAV=Object.freeze([
 ["/ja","銀価格"],["/ja/gold-price","金価格"],["/ja/platinum-price","プラチナ価格"],["/ja/palladium-price","パラジウム価格"],
 ["/ja/metal-comparison","価格比較"],["/ja/metal-calculator","価格計算機"],["/ja/metal-investment","ETF・投資方法"]
]);
const LEGACY=new Set(["/ja","/ja/index","/ja/about","/ja/contact","/ja/data-sources","/ja/disclaimer","/ja/privacy","/ja/terms","/ja/fed-silver-gold","/ja/japan-assets-vs-gold-silver","/ja/silver-bar-guide","/ja/silver-etf","/ja/silver-price-100g","/ja/silver-price-500g","/ja/silver-price-1kg","/ja/silver-price-1oz","/ja/silver-risk","/ja/silver-vs-gold","/ja/wall-street-indicators"]);
export const isJpHome=p=>p==="/ja"||p==="/ja/index";
export const isLegacyJp=p=>LEGACY.has(p.replace(/\/index$/,""));
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const num=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const metals=[["XAG","銀","/ja/"],["XAU","金","/ja/gold-price/"],["XPT","プラチナ","/ja/platinum-price/"],["XPD","パラジウム","/ja/palladium-price/"]];
const symbols={"/ja/gold-price":["XAU","gold"],"/ja/platinum-price":["XPT","platinum"],"/ja/palladium-price":["XPD","palladium"]};
export function jpNavigation(p,publicJp=false){
 const active=isJpHome(p)?"/ja":p.replace(/\/index$/,""),preset= symbols[active];
 return '<nav class="wrap jp-global-nav" aria-label="貴金属・投資ツール"><div class="jg-title"><strong>貴金属価格・比較ツール</strong>'+(publicJp?'':'<span>新機能は確認版</span>')+'</div><div class="jg-links">'+JP_NAV.map(([path,name])=>{
  const query=preset&&path==="/ja/metal-calculator"?"?metal="+preset[0]:preset&&path==="/ja/metal-investment"?"?metal="+preset[1]:"";
  return '<a href="'+path+'/'+query+'"'+(path===active?' aria-current="page"':'')+'>'+name+'</a>';
 }).join("")+'</div></nav>';
}
export function applyJpNavigation(rw,p,qa=false,publicJp=false){
 rw.on("head",{element(e){e.append('<link rel="stylesheet" href="/ja/shell-v5395.css">',{html:true})}});
 // Keep all local navigation on legacy pages. Replace the QA pages' duplicated menu only.
 if(qa)rw.on("header.jp-header nav.jp-nav",{element(e){e.replace(jpNavigation(p,publicJp),{html:true})}});
 else rw.on("header.jp-header",{element(e){e.append(jpNavigation(p,publicJp),{html:true})}});
 return rw;
}
const yen=n=>num(n)?n.toLocaleString("ja-JP",{maximumFractionDigits:2})+"円":"—";
const usd=n=>num(n)?"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
const stamp=d=>new Date(d).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
export function jpOverviewHTML(data={},publicJp=false){
 const cards=metals.map(([s,n,p])=>{
  const d=data[s],g=d?.fx&&num(d.priceUsd)&&num(d.fx.usdJpy)?d.priceUsd*d.fx.usdJpy/31.1034768:null;
  return '<article class="jmo-card jmo-'+s+'" data-jmo-symbol="'+s+'" data-jmo-snapshot="'+esc(JSON.stringify(d||null))+'"><div class="jmo-head"><h3><a href="'+p+'">'+n+'価格</a></h3><span>'+s+'</span></div><p class="jmo-label">純金属 1g</p><strong data-jmo="gram" class="jmo-value">'+yen(g)+'</strong><dl><div><dt>100g</dt><dd data-jmo="100g">'+yen(g===null?null:g*100)+'</dd></div><div><dt>国際 / oz t</dt><dd data-jmo="usd">'+usd(d?.priceUsd)+'</dd></div></dl><p class="jmo-time" data-jmo="time">'+(d?esc("価格 "+stamp(d.updatedAt)+" JST"+(d.fx?" ・為替 "+d.fx.date:" ・為替未確認")):"価格基準日時：未確認")+'</p><p class="jmo-status" data-jmo="status">'+(d?(g===null?"保存参考価格・円換算不可":"保存参考価格"):"有効な保存値なし")+'</p></article>';
 }).join("");
 return '<section class="card section jp-section jmo-overview" id="jp-metal-overview" aria-labelledby="jmo-title"><div class="jmo-heading"><div><h2 id="jmo-title">今日の金・銀・プラチナ・パラジウム価格</h2><p>純金属1gあたりの円換算参考価格</p></div><button type="button" id="jmo-refresh">金・プラチナ・パラジウムの価格を更新</button></div><div class="jmo-grid">'+cards+'</div><p id="jmo-state" class="jp-source" role="status">保存された参考価格を表示します。銀は上の銀価格と同じ取得結果を使用します。銀の取得時に確認した有効な為替も共通で使用します。他の金属の価格自体は更新ボタンで確認できます。</p><p class="jp-source">Gold API・Frankfurter。国際価格の円換算値であり、店頭小売価格や買取価格ではありません。税・加工費・手数料を含みません。価格と為替の基準日時は金属によって異なる場合があります。</p><div class="jmo-tools"><a href="/ja/metal-comparison/"><strong>4金属の価格比較 →</strong><span>騰落率・最大下落率・100万円の参考評価額</span></a><a href="/ja/metal-calculator/"><strong>貴金属価格計算機 →</strong><span>g・kg・純度から金属価値を計算</span></a><a href="/ja/metal-investment/"><strong>ETF・投資方法 →</strong><span>日本の上場商品・NISA・公表費用</span></a></div>'+(publicJp?'':'<p class="jp-source">新しい金属ページと比較ツールは公開前の確認版です。</p>')+'</section>';
}
export async function applyJpOverview(rw,c,publicJp=false){
 let d={};try{d=await readJpCalculator(c)}catch{}
 rw.on("head",{element(e){e.append('<script defer src="/ja/overview-v5395.js?v=5398"></script>',{html:true})}});
 rw.on(".jp-shortcuts-tools",{element(e){e.after(jpOverviewHTML(d,publicJp),{html:true})}});
 return rw;
}