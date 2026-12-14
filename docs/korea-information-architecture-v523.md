# V52.3 — 한국판 정보 구조 및 URL 설계 (2026-12-15 KST)
## 기준/범위
main V51.8 157056a958df4884ca80f2de351ba839e800d99a, V52.2 2c57687a28f659109221844ec97dbb89fab7a120 누적. 사용자 승인 범위 V52.3 설계만. 실제 sitemap.xml blob d4aef4ef152cea1a2a1c5c69577903986a4a5ce0, index.html blob 62c91f0c3a7af93e556bf41bdb0eb2dea44e0e12, navigation-v495.js를 읽어 확인. sitemap 29=한국22+일본7, 이전 조사 기준 일본 신규11 noindex 유지. 실제 main/후보 비교상 기존 운영 파일 diff 0. _redirects 루트 파일 조회 404; Cloudflare routing/배포 실제 상태 미검증. 신규 후보 다섯 경로 .html 및 /index.html 모두 조회 404(파일 충돌 검사, 실제 HTTP URL/Worker 경로 검사 아님). V52.0 병행: XAU/XAG 등 현재가 7/7 사용자 실제 HTTP200, XAU 과거 raw6370 HTTP200, 유효행 파싱 미확정; 신규 history, HG 원단위/기준 시장, 재배포권 검증 완료 전 수치 공개 금지. 한국 먼저, 일본 유지. 신규 UI/운영 파일 수정 및 main 병합 금지.
## 정보 구조
브랜드 Silver Today(표시 스타일은 V52.4), 상단 홈 | 오늘의 시세 | 투자 인사이트 | 자산 비교 | 투자 가이드, 한국어/日本語 전환. 기존 브랜드 앵커 텍스트 '오늘 은시세' 변경은 디자인 승인 뒤 별도 검토. 홈 / 유지. 시세 메뉴 은(기존 / 및 5개 중량), 금/구리/백금(검증 후), 이후 팔라듐. 투자 인사이트: 은 위험·금리·월가지표·신규 분석. 자산 비교: 금은·압구정·백금금·연도별 수익률. 가이드: 은 투자법·ETF·실버바·계산기. 정책은 푸터. PC 상단 가로 메뉴, 모바일 접이식 details/summary 또는 접근성 검증된 메뉴. 기존 navigation-v495.js는 801px 기준, .st-menu/.st-nav-group, Escape/포커스 복귀/외부 클릭, HTML native links. 새 구조가 이를 깨지 않도록 검수. 구현되지 않은 링크는 운영 UI에 숨김; preview에 한해 비활성/예정 표시. 첫 출시 허브는 /#today, /#investment-insights(신규 앵커), /#asset-comparison(신규 앵커), /#investment-guide(신규 앵커)로 연결 가능; 기존 앵커 전부 보존. 독립 /market-prices, /investment-insights, /asset-comparison 허브는 목록 이상의 가치/콘텐츠 확보 후 검토, 초기 빈 허브 생성 금지.
## 한국 기존 22개 URL 매핑 (sitemap 원문)
| URL | 기본 메뉴 | 조치 |
|---|---|---|
| / | 홈·은 시세 | title '오늘 은 시세 | 은 1돈·100g·1kg 가격·실버바 시세', H1 '오늘 은 시세', canonical /, hreflang 보존. 가격 즉시 제공 후 분석 탐색 |
| /silver-price-1don | 시세 | 유지, 단위 탐색 및 금 비교 링크 |
| /silver-price-100g | 시세 | 유지, 실물 비용/관련 단위 |
| /silver-price-500g | 시세 | 유지 |
| /silver-price-1kg | 시세 | 유지, 실버바 비용/매입매도 차이 |
| /silver-price-1oz | 시세 | 유지, 국제 단위 설명 |
| /silver-calculator | 가이드 | 유지, 가격 페이지 보조 |
| /silver-break-even | 가이드 | 유지, 실제 거래조건 입력 |
| /silver-bar-guide | 가이드 | 유지, 비용 및 거래 기준 |
| /silver-investment | 가이드 | 유지, 투자법 |
| /silver-etf | 가이드 | 유지, ETF/ETN |
| /silver-risk | 인사이트 | 유지, 최대낙폭/회복 |
| /silver-vs-gold | 자산 비교 | 유지, 신규 금 시세 상호 링크 |
| /fed-silver-gold | 인사이트 | 유지, 금리인상기 데이터 |
| /wall-street-indicators | 인사이트 | 유지, 지표 |
| /gangnam-vs-gold-silver | 자산 비교 | 기존 대표 기획, 동일 기간/비용·배당 제외/거래 표본 및 권리 한계 |
| /about | 푸터 | 유지 |
| /contact | 푸터 | 유지 |
| /privacy | 푸터 | 유지 |
| /terms | 푸터 | 유지 |
| /disclaimer | 푸터 | 유지 |
| /data-sources | 푸터/데이터 출처 | 유지, 새 공급자와 단위/캐싱/권리 추가 시 검증 |
22/22 고유 기존 URL 보존, 삭제/리디렉션/일괄 제목 변경 없음. 일본 /ja/ 및 관련 페이지 무변경. 새 URL 기존 extensionless 규칙 따른 후보, .html 파일 구현은 Cloudflare 실제 라우팅 검증 후 결정.
## 신규 URL 후보와 페이지 계약
| 순서 | URL | H1 후보 | 본문 고유 질문 | 개발 조건 |
|---|---|---|---|---|
| 1 | /gold-price | 오늘 금 시세 | 1돈/1g/oz 국제 원화 환산, 장기 가격과 은/부동산 비교 | XAU, FX, 과거 범위/권리 |
| 2 | /copper-price | 오늘 구리 시세 | 국제 원단위 및 확인 후 원/kg, 경기/산업 연계 | HG 단위·시장 확정, 실제 history; 폐동 매입/LME 현물로 오인 금지 |
| 3 | /platinum-price | 오늘 백금 시세 | 1g/1돈/oz, 금과 백금 역전 시기 요약 | XPT history 및 기준 |
| 4 | /gold-vs-platinum | 금과 백금, 가격은 언제 역전됐을까? | 동일 통화/단위·공통일 비율, 지속 역전의 정의, 산업 수요 근거 | XAU/XPT 비교 유효범위 및 권리 |
| 5 | /annual-asset-returns | 연도별 자산 수익률 비교 | 실제 가격 변화 순위, USD/KRW 전환, 연초/연말 공통 관측 기준, 당해 YTD 표시 | 각 series 품질, 미확보 N/A, 분배금 미포함 |
P2 /palladium-price, /copper-economy, /platinum-vs-palladium, /gold-vs-bitcoin 등은 후보(경로 충돌 검사 미실시), 순차 승인. P3 oil/FX 독립 확장. 금 1돈/1g/14K 등 얇은 페이지 복제 금지. 수요·거래 기준·고유 콘텐츠 확인 전 /gold-price 한 페이지로 충족. 가격 계산기 추가 기본값 금지. 분석은 정확한 질문 및 실제 근거가 있을 때만 별도 페이지.
## 홈 편집 구조 및 기존 섹션 보호
1 헤더/메뉴. 2 기존 H1+은 1돈/1kg/100g/500g 국제 환산 및 실버바 비용, 기준시각/FX/출처. 3 주요 자산 시세 띠(새 API 검증된 종목만, 은 우선). 4 기존 대표 비교 '2014년 1억원, 2026년 상반기엔 얼마가 됐을까?' 실제 데이터/기준일 및 상세 링크. 5 카테고리 바로가기. 6 은 추이와 1년 가격 위치, 실물 가격차. 7 투자 인사이트(위험, 금리, 금은비, 경제지표), 이미지/편집 제목/그래프 조합. 8 연도별 가격변화 순위(검증 후). 9 투자법/계산기/FAQ/정책. V52.4는 섹션 우선순위의 디자인 변형 3종만, 오늘 가격은 항상 첫 화면 핵심(360px 모바일과 desktop 각각 확인).
기존 DOM id: today, market-pulse, silver-chart, risk, gold-silver, apgujeong-samsung-metals, fed, real-world-check, gold-silver-ratio, calculator 및 모든 동적 수치 id(priceDonHero, price1kg, price100g, price500g, xagPrice, usdKrw, updatedAt, fxDate, apiStatus, silverTrendChart, compareChart, fedChart 등) 보존; 새 wrapper 앵커는 중복 id 금지. app-v31.js, home-v40.js, home-v42.js, price-display-v494.js, navigation-v495.js와 실제 이벤트/selector 회귀 검수. 기존 adsbygoogle 스크립트와 위치/정책 보호, 운영 GA4 설치 상태 이번에 확정하지 않음. 모바일 sticky 광고/배너가 가격을 가리면 안 됨. 본문은 숨기거나 중복 복제하지 말고 접근 가능한 상태 유지.
## 개별 시세 페이지 템플릿이 아닌 편집 규칙
공통 계약: 가격(기준 통화/단위/원화환산 여부/기준시각/출처/실패 표시) → 장기 변화 그래프(지원되는 기간만) → 해당 자산 고유 질문 및 분석 요약 → 관련 콘텐츠 2~3개 → 방법/주의 및 가이드. 금: 1돈과 자산 비교; 구리: 원/kg 및 경기/산업, 폐동과 구분; 백금: 금 대비 비율/산업; 형태/사진/그래프 유형은 각 주제에 맞춤. 네이버/구글 title/H1 명확, canonical 하나, 신규 데이터 없는 페이지 noindex 및 sitemap 제외. 가격은 원화 환산과 실제 거래가 분리. 오래된 가격은 '마지막 확인' 시각, 실패 시 가짜 가격/0원 금지. 현재가 없더라도 설명/출처/검증된 과거 자료는 읽을 수 있어야 함.
## 내부링크 연결 규칙
/ -> 신규 금·구리·백금(승인된 페이지만), /gangnam-vs-gold-silver, /silver-vs-gold; /gold-price -> /silver-vs-gold, /gangnam-vs-gold-silver, /gold-vs-platinum; /platinum-price -> /gold-vs-platinum, /gold-price; /copper-price -> /copper-economy(후속), /wall-street-indicators; /gold-vs-platinum -> 두 시세; /annual-asset-returns -> 실제 포함 자산 시세; 기존 비교 페이지 -> 관련 시세(검증 후 추가). 링크는 native a href, 구체적 앵커, 이동 강요 없음. 가이드/가격 및 자료 출처 양방향. 정책/일본 언어 전환 보존.
## V52.4 디자인 인수인계
사용자 제공 NOL/아정당/무신사 이미지 참고(시안 시 직접 재열람 가능하면 확인), 타 사이트 로고/사진/레이아웃 무단 복제 금지. 3종: A 생활형 플랫폼(아이콘 탐색), B 금융 매거진(기획 중심), C 시세+콘텐츠 혼합(정보 밀도와 탐색). 세 가지 모두 첫 화면 은 가격, 기존 SEO 보존, 동일 콘텐츠·가격/실데이터 구분. 독립 preview, noindex, 운영 광고/GA4 미호출. PC 1440/1280, 모바일 390/360/320 검수; 실제 브라우저 캡처와 사용자 확인. 색·사진·아이콘은 디자인 단계 결정, AI 카드 반복 금지. 이미지 권리 검증/원본 출처, LCP 최적화, 텍스트 읽기. 디자인은 실제 신규 분석이 완료됐다고 표시하지 않음. V52.5 사용자 선택 후 구현.
## 검수 및 측정
현재 설계 정적 확인: 기존 한국 22 URL, 일본 사이트맵 7, root title/H1, 네이티브 메뉴 스크립트, 5 신규 후보 .html/index.html 부재 확인. 배포/HTTP/실제 화면 검증 미실시. 이후 기존 22 URL 응답·canonical·title·H1·링크/광고/API/JS/앵커/모바일/색인 검사, 일본 diff 0 및 noindex/sitemap 유지. GA4 baseline 확인 후 price_to_insight_click(출발 route, target, slot; 개인정보 없음), insight_impression(실제 보임), 평균 참여시간/2페이지 세션/28일 비교. 기존 event 충돌 검사, 검색 지표는 네이버/GSC. 목표는 실험, 승인/순위 보장 아님. 기존 미완료 일본 ETF/risk/Fed/indicators UI/권리/색인, live production QA는 유지.
## 상태
V51.9 1차 통과, V52.0 개발 중 병행, V52.1/V52.2 공개 조사 완료(공식 검색량 미검증), V52.3 설계 완료. V52.4 독립 PC/모바일 시안 3종 다음. 기존 main merge/Cloudflare 배포 없음.