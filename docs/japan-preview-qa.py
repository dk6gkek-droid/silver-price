#!/usr/bin/env python3
"""JP-006 browser and HTTP smoke test. Run against an authenticated-accessible preview.
Install: python -m pip install playwright; python -m playwright install chromium
Usage: python docs/japan-preview-qa.py https://YOUR-PREVIEW.pages.dev
No credentials are read or written. Tests do not submit transactions or change site data.
"""
import sys, re, json
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip("/") if len(sys.argv) == 2 else ""
if not base.startswith("https://"):
    raise SystemExit("Supply the confirmed HTTPS preview base URL.")
if urlsplit(base).hostname == "silver-today.com":
    raise SystemExit("Use the review preview, not production, for JP-006.")
routes = ["", "about/", "data-sources/", "contact/", "privacy/", "terms/", "disclaimer/"]
periods = [30, 90, 365, 1826, 3652, 7305]
report = {"routes": [], "periods": [], "viewports": [], "errors": []}

def check(ok, message):
    if not ok:
        report["errors"].append(message)
    return ok

with sync_playwright() as p:
    browser = p.chromium.launch()
    request = p.request.new_context(base_url=base, timeout=45000)
    for suffix in routes:
        path = "/ja/" + suffix
        try:
            response = request.get(path)
            body = response.text()
            check(response.status == 200, path + " HTTP " + str(response.status))
            check('lang="ja"' in body, path + " lang")
            check('content="noindex,follow"' in body, path + " noindex")
            check('href="https://silver-today.com' + path + '"' in body, path + " canonical")
            check(urlsplit(response.url).path == path, path + " canonical routing")
            report["routes"].append({"path": path, "status": response.status})
        except Exception as e:
            report["errors"].append(path + ": " + str(e))
    try:
        current = request.get("/api/current-jpy")
        q = current.json()
        check(current.ok and q.get("currency") == "JPY" and q.get("jpyPerGram", 0) > 0,
              "current JPY API unavailable")
        report["current"] = {k: q.get(k) for k in ["status", "updatedAt", "fxDate", "jpyPerGram"]}
    except Exception as e:
        report["errors"].append("current JPY API: " + str(e))
    for days in periods:
        try:
            response = request.get("/api/market-history?currency=JPY&days=" + str(days))
            d = response.json()
            check(response.ok and d.get("currency") == "JPY", "history " + str(days) + " API")
            period = d.get("period", {})
            report["periods"].append({"days": days, **period})
            if days in [30, 365]:
                check(period.get("complete") is True, "core chart insufficient: " + str(days))
            if not period.get("complete"):
                check(d.get("stats", {}).get("periodReturnPct") is None and
                      d.get("stats", {}).get("periodMddPct") is None,
                      "incomplete statistics shown: " + str(days))
        except Exception as e:
            report["errors"].append("history " + str(days) + ": " + str(e))
    for width in [320, 360, 390, 768, 1280]:
        context = browser.new_context(viewport={"width": width, "height": 900})
        page = context.new_page()
        page.on("pageerror", lambda err: report["errors"].append("page JS: " + str(err)))
        try:
            page.goto(base + "/ja/", wait_until="domcontentloaded", timeout=45000)
            page.wait_for_function("document.querySelector('#jpStatus').dataset.state !== undefined", timeout=35000)
            page.wait_for_function("['ok','partial','error'].includes(document.querySelector('#jpHistoryStatus').dataset.state)", timeout=45000)
            check(page.locator("#jpStatus").get_attribute("data-state") in ["reference","saved"], "quote UI " + str(width))
            check(page.locator("#jpHistoryBody").is_visible(), "chart UI " + str(width))
            check(page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "horizontal overflow " + str(width))
            for field, value in [("jpW","100"),("jpWG","150"),("jpPW","20"),("jpPG","150"),("jpBuy","250000"),("jpSell","220000")]:
                page.locator("#"+field).fill(value)
            expect(page.locator("#jpWV")).to_contain_text("15,000")
            expect(page.locator("#jpPV")).to_contain_text("2,775")
            expect(page.locator("#jpNeeded")).to_contain_text("13.64%")
            page.locator("#jpSell").fill("0")
            expect(page.locator("#jpNeeded")).to_contain_text("算出不可")
            page.locator("#jpBuy").fill("")
            expect(page.locator("#jpLoss")).to_have_text("—")
            report["viewports"].append({"width": width, "checked": True})
        except Exception as e:
            report["errors"].append("viewport " + str(width) + ": " + str(e))
        finally:
            context.close()
    context = browser.new_context(viewport={"width":390,"height":844})
    page = context.new_page()
    page.route("**/api/current-jpy", lambda route: route.fulfill(status=502, json={"error":"test"}))
    page.route("**/api/market-history?*", lambda route: route.fulfill(status=502, json={"error":"test"}))
    try:
        page.goto(base+"/ja/",wait_until="domcontentloaded")
        expect(page.locator("#jpStatus")).to_have_attribute("data-state","error")
        expect(page.locator("#jpHistoryRetry")).to_be_visible()
        expect(page.locator("#jp-weight-tool-use")).to_be_disabled()
        expect(page.locator("#jpWV")).to_contain_text("15,000")
        report["failure_ui"] = "passed"
    except Exception as e:
        report["errors"].append("failure UI: "+str(e))
    finally:
        context.close()
    # Korean preview regression: root retains Korean content, no Japanese rewrite.
    try:
        k = request.get("/")
        check(k.ok and 'lang="ko"' in k.text() and '오늘 은 시세' in k.text(), "Korean root regression")
        check("https://silver-today.com/ja/" in k.text(), "Korean alternate missing")
    except Exception as e:
        report["errors"].append("Korean preview: "+str(e))
    browser.close()
print(json.dumps(report, ensure_ascii=False, indent=2))
sys.exit(1 if report["errors"] else 0)
