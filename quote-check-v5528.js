(() => {
  const form = document.querySelector('form[data-quote-check]');
  if (!form) return;
  const won = n => n.toLocaleString('ko-KR') + '원';
  const checks = {
    pair([half, kilo]) {
      const gap = 2 * half - kilo;
      const comparison = gap === 0 ? '결제액이 같습니다.' :
        '500g 두 개가 ' + won(Math.abs(gap)) + (gap > 0 ? ' 더 비쌉니다.' : ' 더 저렴합니다.');
      return '500g 두 개 합계 ' + won(2 * half) + ' · ' + comparison +
        ' 1kg 한 개보다 비싸지 않으려면 500g 한 개당 ' + won(Math.floor(kilo / 2)) + ' 이하여야 합니다.';
    },
    coin([spot, paid, net]) {
      const gap = paid - spot;
      const profit = net - paid;
      return '환산가 대비 구매가 차이 ' + won(gap) + ' (' + (100 * gap / spot).toFixed(2) +
        '%) · 즉시 매도 손익 ' + won(profit) + ' (' + (100 * profit / paid).toFixed(2) + '%)';
    },
    remaining([paid, received, fee]) {
      const balance = paid - received;
      return (balance <= 0 ? '첫 매도로 원금을 회수했습니다.' : '남은 원금 ' + won(balance) + '.') +
        ' 두 번째 매도까지 합쳐 손실이 없으려면 수수료 차감 전 견적이 ' +
        won(Math.max(0, balance + fee)) + ' 이상이어야 합니다.';
    }
  };
  const calculate = checks[form.dataset.quoteCheck];
  const fields = Array.from(form.querySelectorAll('input'));
  const result = form.querySelector('output');
  function update() {
    result.textContent = fields.every(field => field.validity.valid)
      ? calculate(fields.map(field => field.valueAsNumber))
      : '금액을 입력하고 각 항목의 허용 범위를 확인하세요.';
  }
  form.addEventListener('input', update);
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  update();
  form.hidden = false;
})();
