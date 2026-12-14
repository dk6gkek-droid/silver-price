# JP-006 / V50.2 QA result — conditional hold

## Completed
- JPY upstream fetch timeout includes JSON response body (15s); browser quote timeout 25s. Older valid reference quotes distinguished from intraday values.
- Local history accepts documented avg_price only, verifies chart endpoint return against reported observed return, identifies latest historical observation older than 7 days.
- 18 fresh source/fixture checks passed: JPY endpoint, saved fallback, error states, price age, math, six history periods, return validation, scope.
- 9 additional mocked market-history endpoint checks passed: shared FX cache, USD independent of FX, partial 20-year range, validation errors, stale fallback.
- Previous JP-005 checks: seven language pairs; unchanged Korean body/title/canonical except language links. Korean API implementation is unchanged in JP-006.
- All checks above are source / mock tests, not measurements from Cloudflare.

## External documentation
Gold API documents XAG / USD current quote and daily history avg_price with an API key. Free historical requests are limited to 10/hour; premium advertised $10/month (see https://gold-api.com/pricing and https://gold-api.com/llms.txt). Terms prohibit abusive traffic (https://gold-api.com/terms). Actual subscription, usable history depth and republication rights not confirmed.
Frankfurter v2 documents base, quotes, from/to, single currency endpoint and commercial API use subject to each underlying provider's terms (https://frankfurter.dev/). No guarantee of matching 20 years of data; verify actual source rights and depth. Existing edge cache is not a global request quota guarantee.

## Blocked / release gates
- Container DNS access to GitHub failed; cannot obtain exact repository files in local Chromium environment via network. Public web access to production root/API, candidate preview and Frankfurter single rate did not return responses. GitHub combined commit status had no entries. No confirmed preview URL or successful Cloudflare build available.
- Real HTTP routing/status, runtime secrets binding, full daily history coverage, browser rendering, and live response latency remain unverified. Do not represent them as passed.
- docs/japan-preview-qa.py is a prepared (not executed against live preview) Playwright test covering 7 routes, current API, 6 chart periods, 5 widths, calculators, error states, and Korean root. Use confirmed preview URL; check actual long-term coverage and whether noindex is present before production.
- Confirm operator disclosures, actual account-level analytics/cookies and external data publication terms before public release. No Japanese advertising or analytics tag has been added.
- Keep all seven Japanese pages noindex and outside sitemap. No production merge, indexing submission or search ranking claim. JP-007 remains on hold until actual preview and operator/data checks are addressed.
