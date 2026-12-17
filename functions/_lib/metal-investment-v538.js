// V53.8 contextual investment guide links only; no upstream calls.
export function linkInvestment(rw,p){
 const metal={"/gold-price":"gold","/platinum-price":"platinum","/palladium-price":"palladium","/silver-etf":"silver","/silver-investment":"silver"};
 if(!metal[p])return;
 rw.on("main",{element(e){e.append('<section class="section editorial"><h2>금속별 ETF와 투자 방법도 비교해 보세요</h2><p>실물·현물형·선물형의 구조, 국내외 상품 비용 및 세금 차이를 확인할 수 있습니다.</p><p><a class="smallbtn chip" href="/metal-investment?metal='+metal[p]+'">금속 ETF·투자 방법 비교 →</a></p></section>',{html:true})}});
}