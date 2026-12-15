# V52.9R3 — 실제 통합 검수 결과 (2026-12-16 KST)
User-provided live report, version v529r3, host v529r2-live-diagnostics-2026.silver-price.pages.dev. 2026-12-15T15:09:11.243Z to 15:09:43.179Z (2026-12-16 00:09 KST), 31.936s. 7/8 pass (87.5%); one HTTP502; two of seven passes used stale FX. This is not a complete production release approval.
| Test | Actual result |
|---|---|
| XAU quote | fresh, USD/toz 3695.620117, KRW/don 592479.2149978885, 15:09:03Z, FX date Dec 15 |
| HG quote | wrapper502, upstream521, source spot, upstream_http |
| XPT quote | fresh, USD/toz 1319.459961, KRW/don 211534.89188954554, 15:09:07Z, FX date Dec 15 |
| XAU KRW365 | 364 obs, 2025-12-15 to 2026-12-13, max gap1, complete, price fresh, FX stale invalid_json |
| XAU USD7305 | 6370 obs, 2006-12-15 to 2026-12-14, max gap3, complete, price fresh |
| XPT KRW365 | 364 obs, 2025-12-15 to 2026-12-13, max gap1, complete, price refreshed, FX stale invalid_json |
| XPT USD7305 | 5538 obs, 2006-12-17 to 2026-12-14, max gap4, complete, price fresh |
| XAU/XPT pair7305 | 5536 matched obs, 2006-12-17 to 2026-12-14, max gap4, complete, latest Pt/Au 35.06519461758526%, last observed downward crossing 2015-03-02 |
All previous network_error results resolved after manual redirect compatibility change; strong evidence for compatibility issue, exact runtime flag not directly inspected. Actual XPT refreshed confirms history acquisition, current XAU/XPT confirms live quote acquisition. No assumption that XAU fresh is new upstream rather than cache. Copper521 indicates upstream connection refusal (Cloudflare https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-521/); do not assume permanent symbol outage. HG native unit not yet verified. Historical FX invalid_json cause not established; quote FX valid, historical FX valid cached fallback, no fabricated rates. Frankfurter docs https://frankfurter.dev/ describe NDJSON for large ranges; consider bounded date windows or incremental refresh with validation and accurate body-timeout diagnostics if failure persists. Do not modify main, retry full suite repeatedly, or request user API key/payment. Next: isolated HG recheck, historical FX refresh reliability, actual browser/visual review, data rights, then further expansion. This commit documents results only, no runtime change and no need to rerun entire R3 suite.