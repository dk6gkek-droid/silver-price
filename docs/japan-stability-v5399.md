# V53.9.9 Cache and coverage review

Base 694848abd5eff6cbf7dd8135c778c28d7ee2ae1a. Production JPY comparison observed 2026-12-18 for the 20-year selection. First days within this window: XAG, XAU and XPT 2006-12-18, XPD 2017-04-30. 2,904 shared dates through 2026-12-17. This is observed coverage, not a provider guarantee.

- For incomplete long XPD history with a good trailing year and a successful full refresh less than seven days ago, request 35 calendar days ending at the last stored day plus new days. The next due refresh after seven days checks the full window again. Keep overlap checks, original observations and partial-result suppression. No scheduled job or additional provider.
- The shared Korean/Japanese D1 cache labels concurrent old reads as saved. On write error return only an independently valid saved payload. After losing a lock use the current row. Reject older USD/JPY observation dates when a valid newer snapshot exists.
- Japanese comparison displays source limitations and saved data. Reuse valid comparison results for 60 seconds in the current page by currency and days. Exclude stale fallback, unavailable results, UTC day changes and near-expiry data.
- Run node docs/jp-v5398.mjs and node docs/jp-v5399.mjs (Node 24). Offline SQLite D1 adapter: 24 concurrent cold readers, one load. Tested rate limiting, invalid/expired data, write failure, ownership loss, FX rollback, incremental/full selection, partial suppression. Local Chromium with simulated responses: seven pages x four widths, one comparison request on repeated submit. No production fault injection or live performance estimate.
- No schema migration. Revert this PR to roll back. Existing readers ignore lastFullAt. No publication, advertising or analytics changes.
