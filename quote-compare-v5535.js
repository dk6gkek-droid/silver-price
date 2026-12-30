// All monetary inputs are whole KRW. A missing buyback quote never means zero proceeds.
const won = n => n.toLocaleString("ko-KR")+"원";
const signed = n => (n>0?"+":"")+won(n);
const pct = n => (100*n).toFixed(2)+"%";
const fields = {price:"상품가",ship:"배송료",extra:"기타 필수비",sell:"매입 제시액",fee:"매도 비용"};
function amount(raw){
  const s=raw.trim();
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s))return null;
  const n=Number(s.replaceAll(",",""));
  return n<=999999999?n:null;
}
export function evaluate(input,spot){
  const values={},invalid=[],n={};
  for(const key of Object.keys(fields)){
    n[key]=amount(input[key]);
    if(key==="sell"&&!input.sell.trim())continue;
    if(key==="fee"&&!input.sell.trim()&&!input.fee.trim())continue;
    if(n[key]===null||((key==="price"||key==="sell")&&!n[key]))invalid.push(key);
  }
  if(!["in","out"].includes(input.vat))invalid.push("vat");
  if(invalid.some(k=>k!=="sell"&&k!=="fee"))return {values,invalid};
  const tax=input.vat==="out"?Math.round(n.price/10):0;
  const total=n.price+tax+n.ship+n.extra;
  values.tax=tax;
  values.total=total;
  if(Number.isFinite(spot)&&spot>0)values.gap=total-spot;
  if(n.sell>0&&!invalid.length){
    values.net=n.sell-n.fee;
    values.profit=values.net-total;
    values.rate=values.profit/total;
    values.target=total+n.fee;
    values.rise=Math.max(0,(values.target-n.sell)/n.sell);
  }
  return {values,invalid};
}
export function compare(a,b,same){
  if(!a.total||!b.total)return "두 상품가와 부가세 조건을 입력하면 총액을 비교합니다.";
  if(!same)return "조건이 같은지 확인하세요. 조건이 다르면 개별 계산 결과만 참고하세요.";
  const diff=a.total-b.total;
  const purchase=diff===0?"결제 총액이 같습니다.":(diff<0?"A":"B")+"의 결제 총액이 "+won(Math.abs(diff))+" 더 적습니다.";
  if(!Number.isFinite(a.profit)||!Number.isFinite(b.profit))return purchase+" 두 매입 제시액이 있어야 매도 손익도 비교할 수 있습니다.";
  const gap=a.profit-b.profit;
  if(gap===0)return purchase+" 즉시 매도 손익은 같습니다.";
  const winner=gap>0?"A":"B";
  const bothLoss=a.profit<=0&&b.profit<=0;
  return purchase+" 바로 팔면 "+winner+"의 "+(bothLoss?"손실이 ":"손익이 ")+won(Math.abs(gap))+(bothLoss?" 더 적습니다.":" 더 높습니다.");
}
function mount(tool){
  const el=id=>document.getElementById("qc-"+id);
  const keys=[...Object.keys(fields),"vat"];
  const sides=["A","B"];
  const example=[
    {price:"2,000,000",vat:"out",ship:"10,000",extra:"0",sell:"1,700,000",fee:"10,000"},
    {price:"2,230,000",vat:"in",ship:"0",extra:"0",sell:"1,750,000",fee:"10,000"}
  ];
  let demo=false,edited=false;
  function render(){
    const q=window.STUnitPending;
    const spot=window.STQuote?.current(q)?Math.round(q.xagUsd*q.usdKrw/31.1034768*1000):null;
    el("spot").textContent=spot?"국제 은 1kg 환산가 "+won(spot)+" · "+window.STQuote.stamp(q.updatedAt)+" · 환율 기준일 "+q.fxDate:"국제 환산가 자료가 없어 환산가 대비 차이는 표시하지 않습니다.";
    const warnings=[];
    const results=sides.map(side=>{
      const node=k=>el(side+"-"+k);
      const input=Object.fromEntries(keys.map(k=>[k,node(k).value]));
      const {values:v,invalid}=evaluate(input,spot);
      const started=input.price.trim()||input.vat||input.sell.trim();
      for(const k of keys)node(k).setAttribute("aria-invalid",String(!!started&&invalid.includes(k)));
      if(started&&invalid.length)warnings.push(side+" 확인 · "+invalid.map(k=>fields[k]||"부가세").join(", "));
      for(const k of ["tax","total","gap","net","profit","rate","target","rise"]){
        const x=v[k];
        node(k).textContent=x===undefined?"—":
          k==="gap"?signed(x)+" ("+pct(x/spot)+")":
          k==="profit"?signed(x):k==="rate"?pct(x):
          k==="rise"?(x===0?"이미 회복":pct(x)):won(x);
      }
      return v;
    });
    el("message").textContent=(demo?(edited?"예시 수정본 · 실제 견적 입력 전 초기화하세요. ":"가상 예시 · "):"")+compare(...results,el("same").checked)+
      (warnings.length?" "+warnings.join(" / ")+". 금액은 9자리 이내 정수로 입력하고 상품가와 매입가는 0보다 크게 입력하세요.":"");
  }
  function fill(sample){
    demo=sample;edited=false;
    sides.forEach((side,i)=>keys.forEach(k=>{
      el(side+"-"+k).value=sample?example[i][k]:(["ship","extra","fee"].includes(k)?"0":"");
    }));
    el("same").checked=sample;
    render();
  }
  el("example").addEventListener("click",()=>fill(true));
  el("reset").addEventListener("click",()=>fill(false));
  tool.addEventListener("input",()=>{edited=true;render()});
  window.addEventListener("st:bar-quote",render);
  window.addEventListener("pageshow",render);
  render();
  tool.hidden=false;
}
if(typeof document!=="undefined")mount(document.getElementById("qc-tool"));
