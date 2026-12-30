/* V49.4: consistent price labels and estimates for browser displays. */
(function(root){
const DAY=86400000, positive=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const time=v=>v==null?NaN:Date.parse(v);
const recent=(v,days)=>Number.isFinite(time(v))&&time(v)<=Date.now()+600000&&Date.now()-time(v)<=days*DAY;
const stamp=v=>Number.isFinite(time(v))?new Date(v).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false})+" (한국시간)":"기준시각 미제공";
const fxDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v&&Date.parse(v)<=Date.now()&&Date.now()-Date.parse(v)<=7*DAY;
const current=d=>!!d&&positive(d.xagUsd)&&positive(d.usdKrw)&&recent(d.updatedAt,4)&&recent(d.fetchedAt,2)&&fxDate(d.fxDate);
function premium(d,c){
 if(!d||!["actual","estimate"].includes(d.mode)||![d.theoretical1kg,d.customerBuy,d.customerSell].every(positive)||d.customerSell>=d.customerBuy||!recent(d.quoteAt,4)||!recent(d.fetchedAt,2))throw Error("price unavailable");
 if(d.mode==="estimate"){
  if(!fxDate(d.fxDate)||d.termsValidThrough!=="2027-06-20"||new Date(Date.now()+9*3600000).toISOString().slice(0,10)>d.termsValidThrough)throw Error("terms review required");
  if(current(c)){const b=c.xagUsd*c.usdKrw/31.1034768*1000;d={...d,theoretical1kg:b,customerBuy:b*1.309,customerSell:b*.93,quoteAt:c.updatedAt,fxDate:c.fxDate}}
 }
 return {...d,premiumPct:(d.customerBuy/d.theoretical1kg-1)*100,roundTripGapPct:(1-d.customerSell/d.customerBuy)*100};
}
const fxWon=n=>n.toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2})+"원";
const costBasis=d=>new Date(Date.parse(d.quoteAt)+9*3600000).toISOString().slice(5,10).replace("-","/")+(d.mode==="actual"?" KB 고시 기준가 대비":" 국제 환산가 대비 · 예상");
function labels(d){
 const actual=d.mode==="actual";
 return {actual,reference:costBasis(d),buy:actual?"KB 고시 구매가":"KB 거래조건 기준 예상 구매가",sell:actual?"KB 고시 환매가":"KB 거래조건 기준 예상 환매가",basis:actual?"KB 고시 기준 1kg":"예상가 계산 기준 1kg",cost:actual?"KB 고시 기준가격":"국제 은 환산가격",hero:actual?"실버바 고시 구매비용 차이":"실버바 예상 추가 비용",rule:actual?"은행 고시 기준 · 시장 프리미엄 아님":"판매마진 19% · 부가세 10% · 시장 프리미엄 아님",source:(actual?"KB국민은행 고시":"은행 고시가격을 확인하지 못해 거래조건으로 계산한 예상값")+" · "+stamp(d.quoteAt)+(d.snapshotStatus==="saved"?" · 최근 저장값":"")+(actual?"":" · 판매마진 19%, 부가세 10%, 매입마진 7%"+(d.fxDate?" · 환율 기준일 "+d.fxDate:""))};
}
function silverAnswer(kind,d){
 const g=d.xagUsd*d.usdKrw/31.1034768;
 const price=m=>Math.round(g*m).toLocaleString("ko-KR")+"원";
 const time=new Date(Date.parse(d.updatedAt)+9*3600000).toISOString().slice(0,16).replace("T"," ");
 const unit=kind==="don"?"1돈(3.75g) "+price(3.75):kind==="hundred"?"100g(약 26.67돈) "+price(100):
  kind==="kg"?"1kg(1,000g) "+price(1000):kind==="bar"?"500g "+price(500)+", 1kg "+price(1000):
  "1돈(3.75g) "+price(3.75)+", 100g "+price(100)+", 1kg "+price(1000);
 return time+" 한국시간 기준, 국제 은 시세의 원화 환산가는 "+unit+"입니다. 환율 기준일은 "+d.fxDate+"입니다. 실버바 구매 시 부가세와 판매마진은 별도입니다.";
}
function updateAnswer(kind,d){
 const el=document.getElementById("silverAnswer");
 if(el&&current(d))el.textContent=silverAnswer(kind,d);
}
root.STQuote={updateAnswer,current,premium,labels,stamp,fxWon};
try{const d=JSON.parse(document.querySelector("main")?.getAttribute("data-silver-quote-v547")||"null");if(current(d))root.STUnitPending=d}catch{}
})(window);
