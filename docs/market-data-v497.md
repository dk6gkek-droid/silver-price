# V49.7 — shared local-currency data foundation (010 / JP-001)

Status: review branch only. No Japanese pages, production merge, indexing submission, or live API verification in this patch.

## Endpoints

- `/api/market-history?currency=KRW&days=365`
- `/api/market-history?currency=JPY&days=365`
- `/api/market-history?currency=USD&days=3652`
- `/api/current-jpy`

Allowed history periods (calendar days): 30, 90, 365, 1826, 3652, 7305. The historical cutoff is yesterday UTC, not an intraday current quote. The requested start and end, actual start and end, matched observations, missing FX observations, maximum calendar-day gap, data retrieval times and sampling method are returned. A requested 20-year range is not proof of available 20-year history.

## Data rules

1. Reuse the existing cached Gold API XAG daily series requested using daily average aggregation. Reject nonpositive or conflicting daily prices; do not substitute a daily maximum or close. Existing KRW / USD endpoints keep their response contracts.
2. Fetch Frankfurter v2 USD/KRW and USD/JPY reference-rate history together, reuse one shared edge cache. Refresh after 24h, use stored history for at most seven days if refresh fails. In-flight deduplication is per worker instance; this is not a globally distributed lock. Gold API's existing raw-history refresh/cache policy is unchanged.
3. Pair the exact UTC calendar date of the metal observation with the reference-rate date. Exclude dates with unavailable FX; no interpolation, forward filling, or later rates. Same calendar date does not guarantee simultaneous market observations.
4. Converted local value per gram = USD/oz × local currency per USD / 31.1034768. Exclude taxes, dealer spreads and transaction costs.
5. Compute observed return and MDD on all matched daily points. For a nominal full period, require first and last observations within 7 days of requested boundaries, span within 15 days of requested duration, at least 55% of calendar days represented, no gap exceeding 14 days. This is a conservative screening heuristic, not proof of a complete market calendar. If incomplete, nominal period return/MDD are null; observed-period figures must be labeled with actual dates. No claim of an all-time high or complete 20-year history.
6. Charts return daily points through 365 days and month-end matched observations for longer spans, plus the first observation. Statistics still use daily points; a month-end chart may not show the worst daily drawdown.
7. Latest comparison uses the last two matched observations, not necessarily yesterday vs today. Display both dates. Local return = (1 + USD return) × (1 + FX return) − 1.
8. JPY current reference quote: reuse the same upstream Gold API price URL and request cache policy, fetch JPY separately (no dependency on KRW success). Require explicit metal timestamp and FX reference date, reject metal quotes older than 4 days or FX dates older than 7 days. A validated fallback is marked saved and only retained for up to 48h since retrieval subject to original source-date limits. Do not call these live execution prices or Japan dealer quotes.
9. Public API output is derived price chart points and statistics, not a bulk upstream FX dump. Provider terms, actual upstream history depth, API quota and publication rights must be checked before public Japanese launch.

## Reference sources

- https://gold-api.com/docs
- https://gold-api.com/terms
- https://frankfurter.dev/
- https://frankfurter.dev/methodology/

Frankfurter documentation confirms time-series parameters `base`, `quotes`, `from`, `to`. Individual underlying provider terms still apply. Direct API response verification was not available in the review session.

## JP next steps

JP-002: Japanese /ja/ main, initial state with no invented prices; JP-003: localized calculators; JP-004: Japanese historical chart and dated FX decomposition; JP-005: canonical/hreflang, policy/source/contact localization; JP-006: real PC/mobile/API tests and data coverage; JP-007: production release and webmaster submissions; JP-008: measure Japanese search and usage after release.
