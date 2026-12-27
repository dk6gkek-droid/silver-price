// V55.0-02. Read-only analysis, no source collection, no estimated retail quotes.
export const VERSION="55.0-02";
const HOUR=3600000, DAY=24*HOUR;
const KB_URL="https://obank.kbstar.com/quics?page=C039209";
export const SOURCES=Object.freeze([
 Object.freeze({id:"kr-standard",name:"한국표준금거래소",host:"goldgold.co.kr",url:"https://goldgold.co.kr/product/detail.html?product_no=239",status:"rights_pending",kind:"retail"}),
 Object.freeze({id:"samsung",name:"삼성금거래소",host:"ssgold.co.kr",url:"https://ssgold.co.kr/shopinfo/faq.html",status:"rights_pending",kind:"retail"}),
 Object.freeze({id:"gs-shop",name:"GS SHOP",host:"m.gsshop.com",url:"https://m.gsshop.com/prd/prd.gs?prdid=1134524127",status:"rights_pending",kind:"retail"}),
 Object.freeze({id:"hana",name:"하나은행",host:"www.kebhana.com",url:"https://www.kebhana.com/cont/mall/mall14/mall1404/index.jsp",status:"rights_pending",kind:"bank"})
]);
const money=x=>Number.isSafeInteger(x)&&x>0&&x<=1e9;
const fee=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e8;
const positive=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const id=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(x);
const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|\+09:00)$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)+(x.endsWith("+09:00")?9*HOUR:0)).toISOString().slice(0,19)===x.slice(0,19);
const day=x=>new Date(Date.parse(x)+9*HOUR).toISOString().slice(0,10);
const validAge=(x,now,age)=>iso(x)&&Date.parse(x)<=now&&now-Date.parse(x)<=age;
const urlMatches=(url,host)=>{try{const u=new URL(url);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&u.hostname===host}catch{return false}};
const pct=(a,b)=>Math.round((a/b-1)*10000)/100;
export function priceMetrics(buy,sell,basis){
 if(!positive(buy)||!positive(sell)||sell>buy||!positive(basis))return null;
 return {premiumPct:pct(buy,basis),roundTripLossPct:-pct(sell,buy),breakEvenRisePct:pct(buy,sell),breakEvenAssumption:"resale_proceeds_scale_proportionally_no_new_costs"};
}
// This accepts only cached actual KB bank quotes, never the estimated fallback.
export function bankSnapshot(d,now=Date.now()){
 if(!d||d.mode!=="actual"||d.basisType!=="kb_quote"||d.sourceUrl!==KB_URL||!validAge(d.quoteAt,now,4*DAY)||!validAge(d.fetchedAt,now,2*DAY)||Date.parse(d.fetchedAt)<Date.parse(d.quoteAt)||d.date!==day(d.quoteAt)||!positive(d.theoretical1kg)||!money(d.customerBuy)||!money(d.customerSell))return null;
 const metrics=priceMetrics(d.customerBuy,d.customerSell,d.theoretical1kg);
 if(!metrics||d.customerSell>=d.customerBuy||d.customerBuy<d.theoretical1kg)return null;
 return {sourceId:"kb",kind:"bank_posted_quote",sourceUrl:KB_URL,quoteAt:d.quoteAt,fetchedAt:d.fetchedAt,weightG:1000,customerBuy:d.customerBuy,customerSell:d.customerSell,basisKrw:d.theoretical1kg,metrics,stale:now-Date.parse(d.quoteAt)>DAY,comparisonEligible:false,notice:"은행 고시가이며 체결가 아님. 재매입 조건 별도 확인."};
}
// A registry supplied by the operator must bind each approved seller to an official hostname.
// No candidate is approved by default. A record cannot grant its own source permission.
export function retailQuote(q,registry=SOURCES,now=Date.now()){
 if(!q||q.mode!=="actual"||!id(q.sellerId)||!id(q.productId)||!id(q.manufacturerId)||!id(q.evidenceId)||q.kind!=="retail"||q.condition!=="new_sealed"||q.currency!=="KRW"||q.quantity!==1||q.weightG!==1000||!Number.isInteger(q.purityPpm)||q.purityPpm<999000||q.purityPpm>1000000||!validAge(q.observedAt,now,DAY)||!validAge(q.fetchedAt,now,DAY)||Date.parse(q.fetchedAt)<Date.parse(q.observedAt)||!money(q.listedKrw)||q.vatIncluded!==true||!fee(q.shippingKrw)||!fee(q.otherFeeKrw)||q.stock!=="available"||q.payment!=="unconditional"||q.delivery!=="domestic_standard")return null;
 const s=registry.find(s=>s.id===q.sellerId&&s.kind==="retail"&&s.status==="approved"&&id(s.permissionId)&&urlMatches(q.sourceUrl,s.host));
 if(!s)return null;
 const totalKrw=q.listedKrw+q.shippingKrw+q.otherFeeKrw;
 if(!money(totalKrw))return null;
 return {sellerId:q.sellerId,productId:q.productId,manufacturerId:q.manufacturerId,weightG:q.weightG,purityPpm:q.purityPpm,condition:q.condition,quantity:1,currency:"KRW",observedAt:q.observedAt,fetchedAt:q.fetchedAt,evidenceId:q.evidenceId,sourceUrl:q.sourceUrl,listedKrw:q.listedKrw,shippingKrw:q.shippingKrw,otherFeeKrw:q.otherFeeKrw,totalKrw,vatIncluded:true,payment:q.payment,delivery:q.delivery};
}
// Strict same manufacturer/model, date, purity, product condition and payment cohort.
// Multiple observations from one seller count only once; same timestamp conflicts fail closed.
export function compareRetail(records,{registry=SOURCES,now=Date.now(),maxSkewHours=2}={}){
 if(!Array.isArray(records)||records.length>1000||!Number.isFinite(now)||!Number.isFinite(maxSkewHours)||maxSkewHours<=0||maxSkewHours>2)throw Error("invalid comparison input");
 const groups=new Map();
 let rejected=0;
 for(const r of records){
  const q=retailQuote(r,registry,now);if(!q){rejected++;continue}
  const k=[q.manufacturerId,q.productId,q.weightG,q.purityPpm,q.condition,q.payment,q.delivery,day(q.observedAt)].join("|");
  if(!groups.has(k))groups.set(k,[]);groups.get(k).push(q);
 }
 const cohorts=[];
 for(const [key,rows] of groups){
  const latest=new Map(),conflicts=new Set();
  for(const q of rows){const old=latest.get(q.sellerId);const t=Date.parse(q.observedAt);if(!old||t>Date.parse(old.observedAt)){latest.set(q.sellerId,q);conflicts.delete(q.sellerId)}else if(t===Date.parse(old.observedAt)&&JSON.stringify(q)!==JSON.stringify(old)){conflicts.add(q.sellerId)}}
  const unique=[...latest.values()].filter(q=>!conflicts.has(q.sellerId));
  const newest=Math.max(...unique.map(q=>Date.parse(q.observedAt)));
  const comparable=unique.filter(q=>newest-Date.parse(q.observedAt)<=maxSkewHours*HOUR);
  const ranked=comparable.length>=2;
  comparable.sort((a,b)=>ranked?a.totalKrw-b.totalKrw||a.sellerId.localeCompare(b.sellerId):a.sellerId.localeCompare(b.sellerId));
  cohorts.push({key,ranked,reason:ranked?null:"fewer_than_two_comparable_sellers",rows:comparable.map(q=>({...q,rank:ranked?1+comparable.filter(r=>r.totalKrw<q.totalKrw).length:null})),excludedOlder:unique.length-comparable.length,excludedConflicts:conflicts.size,spreadKrw:ranked?comparable.at(-1).totalKrw-comparable[0].totalKrw:null});
 }
 return {status:cohorts.some(c=>c.ranked)?"comparable":"insufficient_data",rejected,cohorts};
}
