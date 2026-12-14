# JP-007 — V50.3 production release record
Date: 2026-12-14 (KST). Supersedes prelaunch holds in JP-005/006 for the user-approved release, not the unresolved checks noted below.

## User-confirmed preview
- Commit 61970b7 was successfully redeployed as 54cc8f30.silver-price.pages.dev after adding the Preview GOLD_API_KEY. Production key and settings were not modified.
- Operator provided actual current JPY response: XAG 43.224499 USD/oz, USDJPY 161.33, 224.20028694894975 JPY/g, quote 2026-12-14T07:39:59Z. One initial history error occurred; subsequent one-year and twenty-year requests succeeded.
- One-year response: 2025-12-14 to 2026-12-13, 365 observations, reported return -26.75592129%, MDD -64.28733344%. Twenty-year response: 2006-12-14 to 2026-12-13, 6421 matched observations, return 337.30817816%, MDD -68.03845245%. These are API-reported values, not independently verified market quotations.
- Operator confirmed preview review complete and explicitly requested production merge. Assistant has not independently rendered the live preview; browser/device coverage, all six periods, cold-cache error cause and upstream market-data accuracy remain unverified.

## Release changes
- Preserve V49.6 main backup: backup-before-v503-20261214.
- Publish Japanese home and six supporting pages. Change only Japanese robots meta to index,follow. Preserve self-canonical and reciprocal hreflang. Append seven Japanese canonical URLs to existing 22 sitemap entries. Korean lastmod, robots.txt, _headers, ads.txt, existing AdSense tags and Korean titles/body remain unchanged apart from language links and alternates included in JP-005. No Japanese ad or analytics script introduced.
- GA4 deferred: Korean root source contains no GA4 measurement ID, and GSC Wizard access returned subscription_required. Do not reuse TWF's unrelated ID. Establish a Silver Today data stream and update Japanese privacy disclosures before adding GA4. Confirm actual account-level analytics/cookies, operator details and applicable requirements.
- Gold API terms section 9 explicitly permits commercial API use on websites (https://gold-api.com/terms, checked 2026-12-14). Frankfurter permits commercial use and caching of default blended rates (https://frankfurter.dev/); this does not license individual providers' raw data. Respect API limits and applicable third-party rights; these findings do not establish that unrestricted raw-data redistribution is licensed. This release publishes derived reference values, not a raw FX export.
- Production deployment and search submissions require independent confirmation after merge. Bing Webmaster Tools / GSC access not verified; GSC Wizard refused access due to subscription. Do not report a successful submission or indexing before actual confirmation.

## Production smoke checks
1. Confirm main deployment success with the merge commit in Cloudflare.
2. Open https://silver-today.com/ja/ and /api/current-jpy; check current and history charts and all calculator controls on actual devices.
3. Confirm https://silver-today.com/sitemap.xml includes all 29 URLs, canonical Japanese URLs return 200 and no X-Robots-Tag noindex on production; verify Korean root and existing API remain normal.
4. Submit the updated sitemap in verified Bing Webmaster Tools and GSC properties. Record acceptance separately from indexing.
5. JP-008: Japanese landing-page impressions, clicks, query and device breakdown after 30/60 days. Configure a distinct GA4 data stream before claiming GA4 measurement.
