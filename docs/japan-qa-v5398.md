# V53.9.8 Japanese price and chart QA
Base 50d411032bf9b999cc57089c96513f5ce692f039. 2026-12-18 KST.

## Production observations before patch
- Japan home and calculator showed XAU at the same displayed USD price and minute but different JPY/g (19,137.38 vs 19,145.66). FX snapshots may differ between requests. The fresh D1 read path could bypass selection of a newer eligible edge observation. Both read paths now use chooseJpyFx. Show the applied rate on overview and calculator. No synchronization guarantee across different refresh times.
- Japan calculator: K18 10g yielded 7.5g and JPY 143,592.45 from JPY 191,456.60 for pure gold. Korean home loaded its domestic quote and performance.
- JPY comparison completed for 30, 90, 365 and 1826 days. Both 3652 and 7305 showed partial coverage from 2017-04-30 to 2026-12-17 with 2,904 observations. No ranking or period returns. Do not backfill. Changing period/currency now clears obsolete results before a new request.
- Cross-checked ETF identities on issuer pages (MUFG, BlackRock, Global X). No tax or eligibility audit.
## Offline verification
Run node docs/jp-v5398.mjs from repo root (Node 24). Synthetic cache selection, expiry, missing FX, 36 history combinations and partial coverage. Browser harness: 7 local Japanese pages at 360/390/430/1440 CSS pixels, no document overflow. Injected navigation and simulated quotes. Checked calculator unit and purity changes, chart invalidation. Local renders do not substitute for device or post-deploy observations.
## Deployment checks
Check /release-info.json, compare JPY/g with matching price and FX snapshots, verify filter reset and partial history. Keep publication and ads settings unchanged. Revert this PR if regressions occur.
