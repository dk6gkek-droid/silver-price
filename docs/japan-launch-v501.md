# JP-005 / V50.1 — Japanese SEO and disclosure pages
Status: review only. Do not merge into production before JP-006 and JP-007 release gates.

Japanese canonical routes: /ja/, /ja/about/, /ja/data-sources/, /ja/contact/, /ja/privacy/, /ja/terms/, /ja/disclaimer/.
All seven Japanese pages deliberately retain noindex,follow. They are not added to the production sitemap yet. robots.txt stays crawlable so noindex is readable. The corresponding Korean pages include reciprocal ja/ko hreflang and a Japanese language link in this branch only. Existing Korean titles, canonicals and index directives must stay unchanged. Do not add unrelated Korean investment pages as alternates.

## JP-006 review gates
- Verify final URL, status 200, canonical, reciprocal hreflang and noindex with actual preview HTTP responses; ensure directory trailing-slash routing and redirects work.
- Real browser tests at mobile and desktop widths, current JPY and all six historical periods, three calculators and unavailable/stale states. Verify dates/coverage, upstream terms and quota, and no regression on Korean pages.
- Review Japanese copy, disclosures and the actual Cloudflare/account-level configuration (analytics, cookies, external transmissions, logs, subprocessors, international processing, retention, email handling). Source inspection alone cannot confirm deployment settings.
- The Japanese policy is a draft aligned to the inspected code and existing Korean operator policy, not a legal compliance certificate. Confirm the operator identity/disclosure details, actual data handling, applicable Japanese APPI and any relevant external transmission and advertising rules before publishing; do not invent name, address or retention durations. Obtain legal review if needed.
- No GA or AdSense tags added to Japanese pages in this patch. If account-level injection exists, reconcile the policy and any applicable consent/disclosure controls before release. If adding tags later, disclose actual providers, data, purposes, cookies, choices, cross-border handling and relevant policy links first.

## JP-007 release gates (not performed in JP-005)
- Explicit release approval after JP-006. Remove noindex from all seven Japanese HTML pages; verify no X-Robots-Tag or other blocking directive. Keep self-canonical and reciprocal hreflang.
- Add seven exact Japanese canonical URLs to sitemap.xml; do not change Korean lastmod indiscriminately. Verify robots.txt sitemap reference, HTTP status and route behavior.
- Confirm production site and both languages, then submit sitemap in Bing Webmaster Tools (and Google Search Console when available). Do not claim submission/indexing unless verified.
- Do not claim a ranking, search volume or indexing result from these code changes. JP-008 measures actual Japanese traffic after release.

## References reviewed
- Google localized versions: https://developers.google.com/search/docs/specialty/international/localized-versions
- PPC foreign operators / APPI: https://www.ppc.go.jp/all_faq_index/faq1-q11-2/
- Google publisher privacy disclosures: https://support.google.com/publisherpolicies/answer/10437794
