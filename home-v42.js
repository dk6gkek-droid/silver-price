/* V55.0-07: the chart uses the same validated daily-average model as SSR. */
(()=>{
 const $=id=>document.getElementById(id),buttons=[...document.querySelectorAll(".silver-trend-range")];let selected=365;
 function draw(days){
  const lib=state.historyModule,r=state.historyModel?.ranges?.[days],box=$("homeHistoryChart");
  if(!lib||!state.historyModel||!box)return;
  const label=days===30?"최근 1개월":days===90?"최근 3개월":"최근 1년",summary=lib.rangeSummary(r);
  if(!r){box.textContent="해당 기간의 공통 기준 일별 자료가 충분하지 않습니다.";$("silverTrendChange").textContent=label+" 자료 부족";$("silverTrendRange").textContent="기간 시작·종료 및 관측 공백 기준 미충족";return}
  box.innerHTML=lib.chartSvg(r);
  $("silverTrendChange").textContent=label+" 일별 평균 "+summary.change;
  $("silverTrendChange").className=r.pct>=0?"up":"down";$("silverTrendRange").textContent=summary.detail;
 }
 function ready(){if(!state.historyModel)return;if(!state.historyModel.ranges[365]){for(const id of ["rangeLow","rangeNow","rangeHigh"])$(id).textContent="자료 없음";$("rangePositionText").textContent="1년 범위 확인 불가";$("rangeInterpret").textContent="기간 관측 자료 부족";$("rangeFill").style.width="0";$("rangeDot").style.visibility="hidden";}for(const b of buttons)b.disabled=false;draw(selected)}
 for(const b of buttons)b.addEventListener("click",()=>{if(!state.historyModel)return;selected=Number(b.dataset.days);buttons.forEach(x=>x.classList.toggle("active",x===b));draw(selected)});
 window.addEventListener("st:home-history-ready",ready);ready();
})();
