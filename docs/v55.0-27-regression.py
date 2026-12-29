import sys
import unittest
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import google_index_v5526 as g


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.main = False
        self.links = set()
        self.ids = set()
        self.canonicals = []
        self.h1 = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "main":
            self.main = True
        if tag == "link" and a.get("rel") == "canonical":
            self.canonicals.append(a.get("href"))
        if tag == "h1":
            self.h1 += 1
        if self.main and tag == "a" and "nofollow" not in a.get("rel", "").split():
            self.links.add(a.get("href"))
        self.ids.add(a.get("id"))

    def handle_endtag(self, tag):
        if tag == "main":
            self.main = False


class TestReview(unittest.TestCase):
    def result_for(self, date, **extra):
        record = dict(status="제외", crawl=date, **extra)
        return g.compare([g.BASE], {g.BASE: record}, {}, {g.BASE: "2026-12-28"})[0]

    def test_dates(self):
        for date in ["", "1970-01-01", "1970-01-01T00:00:00Z", "2026-02-30"]:
            row = self.result_for(date, reason="발견됨")
            self.assertEqual((row["crawl"], row["timing"]), ("", "수집일 미확인"))
            self.assertIn("내부 링크", row["review"])
        for date, expected in [("2026-12-27", "수정 전"), ("2026-12-28T17:00:00Z", "같은 날"),
                               ("2026-12-29", "수정 후")]:
            self.assertEqual(self.result_for(date)["timing"], expected)

    def test_precedence(self):
        for flags in [dict(robots="DISALLOWED"), dict(indexing="BLOCKED_BY_META_TAG"),
                      dict(fetch="SERVER_ERROR")]:
            self.assertIn("차단", self.result_for("2026-12-27", **flags)["review"])
        self.assertIn("대표 주소", self.result_for("", google=g.BASE+"other")["review"])
        for status in ["미확인", "자료 충돌", "조회 실패"]:
            self.assertEqual(g.review(dict(status=status), g.BASE, "수정 전"), "URL 검사 자료 확인")

    def test_priority_pages(self):
        dates = g.sitemap_dates((g.ROOT / "sitemap.xml").read_bytes())
        markers = {"": "homeHistoryChart", "silver-bar-guide": "worked-example",
                   "silver-calculator": "worked-example", "silver-break-even": "beForm",
                   "silver-investment": "physical", "silver-etf": "rollover",
                   "wall-street-indicators": "fxImpactLive"}
        for slug in g.PRIORITY:
            with self.subTest(slug=slug):
                page = Page()
                page.feed((g.ROOT / ((slug or "index") + ".html")).read_text(encoding="utf-8"))
                self.assertTrue(g.calendar_day(dates[g.BASE + slug]))
                self.assertEqual(page.canonicals, [g.BASE + slug])
                self.assertEqual(page.h1, 1)
                self.assertIn(markers.get(slug, "unit-tool"), page.ids)
                if not slug:
                    self.assertFalse({"/" + p for p in g.PRIORITY if p} - page.links)


if __name__ == "__main__":
    unittest.main()
