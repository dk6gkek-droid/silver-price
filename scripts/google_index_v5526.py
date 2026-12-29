"""Silver Today • local read-only URL Inspection and GSC export comparison."""
import argparse
import csv
import io
import json
import os
import re
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "private-data" / "google-index"
BASE = "https://silver-today.com/"
DOMAIN = "sc-domain:silver-today.com"
API = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect"
LIMIT = 16 * 1024 * 1024
PRIORITY = ["", "silver-price-1don", "silver-price-1kg", "silver-price-100g",
            "silver-price-500g", "silver-price-1oz", "silver-calculator", "silver-bar-guide",
            "silver-investment", "silver-break-even", "silver-etf", "wall-street-indicators"]
KNOWN = {"색인됨", "제외", "색인 오류"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def read_url(req):
    with urllib.request.build_opener(NoRedirect).open(req, timeout=20) as res:
        body = res.read(2000001)
        if len(body) > 2000000:
            raise ValueError("응답 크기 초과")
        return body


def sitemap_dates(xml):
    if len(xml) > 2000000 or b"<!DOCTYPE" in xml.upper():
        raise ValueError("잘못된 사이트맵")
    entries = ET.fromstring(xml).findall("{*}url")
    urls = [e.findtext("{*}loc") or "" for e in entries]
    if not urls or len(set(urls)) != len(urls):
        raise ValueError("빈 사이트맵 또는 중복 URL")
    for u in urls:
        if not u.startswith(BASE) or not re.fullmatch(r"(?:[a-z0-9-]+|ja/(?:[a-z0-9-]+/)?)?", u[len(BASE):]):
            raise ValueError("검사 범위 밖의 주소")
    rank = {BASE+p: i for i, p in enumerate(PRIORITY)}
    dates = {e.findtext("{*}loc"): e.findtext("{*}lastmod") or ""
             for e in entries}
    return {url: dates[url] for url in sorted(urls, key=lambda u: rank.get(u, 999))}


def targets(xml):
    return list(sitemap_dates(xml))


def inspection(payload):
    index = payload.get("inspectionResult", {}).get("indexStatusResult") or {}
    status = {"PASS": "색인됨", "NEUTRAL": "제외", "FAIL": "색인 오류"}.get(index.get("verdict"), "미확인")
    return dict(status=status, source="URL 검사", reason=index.get("coverageState", ""),
                crawl=index.get("lastCrawlTime", ""), google=index.get("googleCanonical", ""),
                declared=index.get("userCanonical", ""), robots=index.get("robotsTxtState", ""),
                indexing=index.get("indexingState", ""), fetch=index.get("pageFetchState", ""))


def inspect_urls(urls, site, token, get=read_url):
    results = {}
    for url in urls:
        data = json.dumps(dict(siteUrl=site, inspectionUrl=url, languageCode="ko-KR")).encode()
        req = urllib.request.Request(API, data=data, headers={
            "Authorization": "Bearer " + token, "Content-Type": "application/json"})
        try:
            results[url] = inspection(json.loads(get(req)))
        except urllib.error.HTTPError as exc:
            results[url] = dict(status="조회 실패", reason=f"HTTP {exc.code}", source="URL 검사")
            if exc.code in (401, 403, 429) or exc.code >= 500:
                break
        except (ValueError, OSError, AttributeError):
            results[url] = dict(status="조회 실패", reason="통신 또는 응답 형식 오류", source="URL 검사")
            break
        time.sleep(0.15)
    return results


def sheets(path):
    if path.stat().st_size > LIMIT:
        raise ValueError("파일 크기 초과")
    kind = path.suffix.lower()
    if kind == ".csv":
        yield csv.reader(io.StringIO(path.read_text(encoding="utf-8-sig")))
        return
    if kind not in (".xlsx", ".zip"):
        raise ValueError("XLSX, ZIP 또는 CSV만 지원")
    with zipfile.ZipFile(path) as z:
        if len(z.infolist()) > 150 or sum(x.file_size for x in z.infolist()) > LIMIT:
            raise ValueError("압축 해제 크기 초과")
        if kind == ".zip":
            for member in z.namelist():
                if member.lower().endswith(".csv"):
                    yield csv.reader(io.StringIO(z.read(member).decode("utf-8-sig")))
            return
    from openpyxl import load_workbook
    book = load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        for sheet in book:
            yield sheet.iter_rows(values_only=True, max_col=12, max_row=10005)
    finally:
        book.close()


def import_export(path, status, reason, records):
    found = 0
    for rows in sheets(path):
        header = [str(v).strip().lower() for v in next(rows, [])]
        if "url" not in header:
            continue
        col = header.index("url")
        date = next((i for i, s in enumerate(header) if "크롤링" in s or "last crawl" in s), None)
        for row in rows:
            u = str(row[col]).strip() if col < len(row) else ""
            if not u.startswith(BASE):
                continue
            found += 1
            crawl = str(row[date] or "") if date is not None and date < len(row) else ""
            item = dict(status=status, reason=reason, crawl=crawl, source="GSC 내보내기")
            old = records.get(u)
            if old and (old["status"], old["reason"]) != (status, reason):
                item = dict(status="자료 충돌", reason="동일 URL의 판정 또는 사유 불일치", source="GSC 내보내기")
            records[u] = item
    if not found:
        raise ValueError("실버투데이 URL 예시 표가 없습니다. 사유별 상세 파일을 확인하세요.")


def calendar_day(value):
    # Compare the reported calendar days only. A date-only lastmod has no time zone.
    try:
        day = datetime.fromisoformat((value or "").strip().replace("Z", "+00:00")).date()
        return day.isoformat() if day.year > 1970 else ""
    except ValueError:
        return ""


def review(item, url, timing):
    if item["status"] not in KNOWN:
        return "URL 검사 자료 확인"
    if (item.get("robots") == "DISALLOWED" or (item.get("indexing") or "").startswith("BLOCKED")
            or item.get("fetch") not in (None, "", "SUCCESSFUL", "PAGE_FETCH_STATE_UNSPECIFIED")):
        return "수집 및 색인 차단 점검"
    if any(item.get(key) and item[key] != url for key in ("google", "declared")):
        return "대표 주소 확인"
    if item["status"] == "색인됨":
        return "유지 관찰"
    if item["status"] == "색인 오류":
        return "URL 검사 오류 원인 점검"
    if timing == "수정 전":
        return "수정본 실시간 테스트"
    if timing == "수정 후":
        return "제외 사유 및 본문 재검토"
    if timing == "수집일 미확인" and "발견됨" in item.get("reason", ""):
        return "내부 링크 및 수집 가능 여부 확인"
    return "URL 검사로 시점 확인"


def compare(urls, records, previous, modified=None):
    rows = []
    for u in urls:
        item = records.get(u, dict(status="미확인", reason="해당 URL 검사 자료 없음"))
        old = previous.get(u, {}).get("status", "")
        new = item["status"]
        change = ""
        if old in KNOWN and new in KNOWN and old != new:
            change = "색인 진입" if new == "색인됨" else "색인 이탈" if old == "색인됨" else "판정 변경"
        google = item.get("google")
        item = item.copy()
        crawl = calendar_day(item.get("crawl"))
        if not crawl:
            item["crawl"] = ""
        lastmod = calendar_day((modified or {}).get(u))
        timing = ("수집일 미확인" if not crawl else "수정일 미확인" if not lastmod else
                  "수정 전" if crawl < lastmod else "수정 후" if crawl > lastmod else "같은 날")
        rows.append(dict(lastmod=lastmod, timing=timing, review=review(item, u, timing),
                         url=u, priority=1 if u[len(BASE):] in PRIORITY else 2,
                         **item, previous=old, change=change,
                         canonical="다른 URL" if google and google != u else "일치" if google else "미확인"))
    return rows


def safe(value):
    text = str(value or "")
    return "'"+text if text.lstrip().startswith(("=", "+", "-", "@")) else text


def save(rows, folder, source):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc)
    name = timestamp.strftime("%Y%m%dT%H%M%S%fZ")
    cols = "priority url status reason source previous change crawl declared google canonical robots indexing fetch lastmod timing review".split()
    with (folder/(name+".csv")).open("x", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow("검사순서 URL 판정 사유 근거 이전판정 변화 마지막크롤링 선언URL Google선택URL 대표주소일치 robots 색인허용 수집결과 사이트맵수정일 크롤링시점 확인항목".split())
        writer.writerows([safe(r.get(k)) for k in cols] for r in rows)
    with (folder/(name+".json")).open("x", encoding="utf-8") as f:
        json.dump(dict(site=BASE, runUTC=timestamp.isoformat(), evidence=source, rows=rows), f, ensure_ascii=False, indent=2)
    return name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sitemap", type=Path)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--indexed", action="append", type=Path, default=[])
    parser.add_argument("--excluded", action="append", nargs=2, metavar=("REASON","FILE"), default=[])
    parser.add_argument("--as-of", type=lambda d: datetime.strptime(d, "%Y-%m-%d").date())
    parser.add_argument("--inspect", type=int, choices=range(1,26), metavar="1..25")
    parser.add_argument("--batch", type=Path, action="append", default=[])
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--site", choices=[DOMAIN,BASE], default=DOMAIN)
    args = parser.parse_args()
    export = bool(args.indexed or args.excluded)
    if args.batch and (export or args.inspect):
        parser.error("동일 날짜의 URL 검사 JSON만 합칠 수 있습니다.")
    if export and (args.inspect or not args.as_of):
        parser.error("동일 기준일의 내보내기 파일과 --as-of 날짜만 사용하세요.")
    if args.inspect and not os.getenv("GSC_ACCESS_TOKEN"):
        parser.error("로컬 환경에 읽기 전용 OAuth 액세스 토큰이 필요합니다.")
    xml = args.sitemap.read_bytes() if args.sitemap else read_url(BASE+"sitemap.xml")
    modified = sitemap_dates(xml)
    urls = list(modified)
    previous = {}
    if args.previous:
        p = json.loads(args.previous.read_text(encoding="utf-8"))
        if p["site"] != BASE:
            parser.error("다른 사이트의 비교 자료")
        previous = {r["url"]:r for r in p["rows"]}
    records = {}
    batch_day = None
    for path in args.batch:
        b = json.loads(path.read_text(encoding="utf-8"))
        day = b["runUTC"][:10]
        if b["site"] != BASE or b["evidence"] != "URL Inspection" or batch_day not in (None, day):
            parser.error("같은 UTC 날짜의 실버투데이 API 검사만 병합할 수 있습니다.")
        batch_day = day
        for row in b["rows"]:
            if row.get("source") != "URL 검사":
                continue
            url = row["url"]
            if url in records:
                parser.error("겹치는 검사 구간입니다.")
            records[url] = {k:row[k] for k in ("status","reason","source","crawl","google","declared","robots","indexing","fetch") if k in row}
    for path in args.indexed:
        import_export(path, "색인됨", "유효 URL 내보내기", records)
    for reason, path in args.excluded:
        import_export(Path(path), "제외", reason, records)
    if args.inspect:
        if not 0 <= args.offset < len(urls):
            parser.error("검사 시작 위치 오류")
        records = inspect_urls(urls[args.offset:args.offset+args.inspect], args.site, os.environ["GSC_ACCESS_TOKEN"])
    rows = compare(urls, records, previous, modified)
    source = "GSC "+str(args.as_of) if export else "URL Inspection" if args.inspect else "목록만"
    if batch_day:
        source = "URL Inspection "+batch_day
    if args.previous:
        old_date = p["evidence"].split()[-1]
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", old_date):
            old_date = p["runUTC"][:10]
        new_date = str(args.as_of) if export else batch_day or datetime.now(timezone.utc).date().isoformat()
        if old_date > new_date:
            parser.error("이전 자료가 현재 자료보다 최신입니다.")
    name = save(rows, OUT, source)
    print(name, source, len(rows), dict(Counter(r["status"] for r in rows)))
    print("사이트맵 외 별도 URL 수", len(records.keys()-set(urls)))
    if any(r["status"] in ("조회 실패","자료 충돌") for r in rows):
        raise SystemExit(2)


if __name__ == "__main__":
    main()
