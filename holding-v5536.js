// Cash break-even in whole won. Growth is relative to today's gross buyback quote.
const valid=(n,min,max=1e12)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function scenario(buy,sell,fee,monthly,years){
  if(!valid(buy,1)||!valid(sell,1)||!valid(fee,0)||!valid(monthly,0,1e9)||!valid(years,1,30))return null;
  const storage=monthly*12*years;
  const target=buy+fee+storage;
  const growth=Math.max(0,(target-sell)/sell);
  return {storage,target,growth,annual:years===1?growth:Math.expm1(Math.log1p(growth)/years)};
}
const won=n=>n.toLocaleString("ko-KR")+"원";
const pct=n=>n>0&&n<0.00005?"0.01% 미만":(100*n).toLocaleString("ko-KR",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
const required=n=>n===0?"상승 불필요":pct(n);
function mount(){
  const el=id=>document.getElementById(id);
  const set=(id,value)=>{el(id).textContent=value};
  const form=el("beForm");
  function render(){
    const [buy,sell,fee,monthly,years]=["beBuy","beSell","beFee","beMonthly","beYears"].map(id=>el(id).valueAsNumber);
    const today=scenario(buy,sell,fee,0,1);
    const future=scenario(buy,sell,fee,monthly,years);
    if(today){
      const profit=sell-fee-buy;
      set("beProfit",won(profit));
      set("beRate",pct(profit/buy));
      set("beTarget",won(today.target));
      set("beGrowth",required(today.growth));
      set("beStatus","현재 매도 기준 · 앞으로 낼 보관비는 아래 기간별 계산에만 반영합니다.");
    }else{
      for(const id of ["beProfit","beRate","beTarget","beGrowth"])set(id,"입력 확인");
      set("beStatus","구매가와 재매입 견적은 1원 이상, 매도 비용은 0원 이상으로 입력하세요. 각 금액은 1조원 이하 정수입니다.");
    }
    const body=el("beRows");
    body.replaceChildren();
    el("beTable").hidden=!future;
    if(!future){
      set("beSummary",today?"추가 보유기간은 1~30년, 월 보관비는 0~10억원 이내의 정수로 입력하세요.":"위 구매 총액, 재매입 견적과 매도 비용을 확인하세요.");
      return;
    }
    set("beSummary",years+"년 뒤 본전 매도가는 "+won(future.target)+"입니다. "+
      (future.growth?"현재 재매입 견적에서 총 "+pct(future.growth)+", 연평균 "+pct(future.annual)+" 올라야 합니다.":"현재 재매입 견적이 유지되면 비용을 모두 회수할 수 있습니다."));
    for(const year of [...new Set([1,3,5,10,years])].sort((a,b)=>a-b)){
      const v=scenario(buy,sell,fee,monthly,year);
      const row=body.insertRow();
      const heading=document.createElement("th");
      heading.scope="row";
      heading.textContent=year+"년";
      if(year===years){row.className="be-selected";heading.setAttribute("aria-current","true")}
      row.append(heading);
      for(const value of [won(v.storage),won(v.target),required(v.annual)])row.insertCell().textContent=value;
    }
  }
  form.addEventListener("submit",e=>{e.preventDefault();render()});
  form.addEventListener("input",render);
  form.addEventListener("reset",()=>setTimeout(render,0));
  window.addEventListener("pageshow",render);
  render();
}
if(typeof document!=="undefined")mount();
