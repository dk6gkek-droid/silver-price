# JP-009 / V50.4 — Japan content expansion candidate
Base: production main V50.3 be1e4f1. Do not merge without live preview review and operator approval. JP-008 remains the later traffic measurement task.
## Implemented
- /ja/silver-vs-gold/ (noindex until release): 5/10/20 year JPY indexed gold and silver comparison, return, MDD, historical gold/silver ratio chart, last observed ratio and observed min/max.
- /api/gold-silver-jpy?days=1826|3652|7305: exact UTC intersection of Gold API XAU/XAG daily averages and shared Frankfurter USD/JPY FX. No interpolated dates. Daily statistics, monthly chart sample plus first. Partial history hides full-period return/MDD. No spot quote claim.
- Japanese home card immediately after silver history; existing title/H1/sections untouched. Korean pages, sitemap, ads, robots, existing API calculations unchanged. Export fxData only to reuse cache.
## Verification
26 source/fixture checks passed: 18 across three periods, 3 mock endpoint error statuses, 5 focused MDD/ratio/missing/duplicate checks. These are synthetic test data, not live API or browser validation. Verified home diff only adds one card. No production merge.
Actual XAU history, availability/cold cache and rate limits, chart render at mobile/desktop, all 3 periods, and API values remain to be checked using Cloudflare preview. Preview branch alias may be protected by existing Cloudflare Access.
## Follow-up candidate order
JP-010 Japan weight-specific tools: 100g accumulation (manual scenarios first; historical monthly accumulation clearly distinct), 500g price change, 1kg dealer quote comparisons, 1oz USD/JPY scenarios. 1don is a Korean unit; do not copy. SV925 already supported on home.
JP-011 physical bullion guide: Japanese consumption tax, buy/sell spreads, dealer quotes with source/terms and date, no KB estimates or false real prices.
JP-012 investment methods and Japanese listed funds/ETFs, official issuer and exchange sources; fees/tax/account eligibility with verified as-of date.
JP-013 standalone risk, Fed hiking cycles and market indicators, actual same-date JPY calculations rather than Korean KRW values.
JP-014 Japanese asset comparison only if adequate licensed and comparable data exist. No Samsung/Apgujeong; evaluate gold/silver, Japanese equities (e.g. TOPIX), Japanese housing index separately; align returns and limitations.
Release per batch: preview live QA, then explicit approval, reciprocal hreflang where equivalent, sitemap addition, production check. Existing Japan home URL/title protected.
