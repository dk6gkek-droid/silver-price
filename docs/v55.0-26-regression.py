import sys
import json
import zipfile
import unittest
import tempfile
import urllib.error
from pathlib import Path
from unittest.mock import patch
from openpyxl import Workbook

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
import google_index_v5526 as g

U=g.BASE+"silver-price-1kg"
V=g.BASE+"ja/"
XML=f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{V}</loc></url><url><loc>{U}</loc></url></urlset>'.encode()


class TestGoogle(unittest.TestCase):
    def test_scope(self):
        self.assertEqual(g.targets(XML),[U,V])
        for x in [XML.replace(V.encode(),U.encode()),XML.replace(b"silver-today.com",b"other.com"),b"<urlset/>"]:
            with self.assertRaises(ValueError): g.targets(x)

    def test_missing(self):
        old={U:dict(status="색인됨")}
        row=g.compare([U],{},old)[0]
        self.assertEqual((row["status"],row["change"]),("미확인",""))
        self.assertEqual(g.compare([U],{U:dict(status="제외")},old)[0]["change"],"색인 이탈")
        self.assertEqual(g.compare([U],old,{U:dict(status="제외")})[0]["change"],"색인 진입")

    @patch("google_index_v5526.time.sleep")
    def test_inspect(self,_):
        def stub(req):
            self.assertEqual(req.full_url,g.API)
            self.assertEqual(json.loads(req.data)["inspectionUrl"],U)
            return json.dumps({"inspectionResult":{"indexStatusResult":{
                "verdict":"NEUTRAL","coverageState":"Duplicate","googleCanonical":V,"userCanonical":U}}})
        r=g.compare([U],g.inspect_urls([U],g.DOMAIN,"fixture",stub),{})[0]
        self.assertEqual((r["status"],r["canonical"],r["reason"]),("제외","다른 URL","Duplicate"))
        self.assertEqual(g.inspection({})["status"],"미확인")
        for v,s in [("PASS","색인됨"),("FAIL","색인 오류"),("PARTIAL","미확인")]:
            self.assertEqual(g.inspection({"inspectionResult":{"indexStatusResult":{"verdict":v}}})["status"],s)

    def test_stop(self):
        def limit(req): raise urllib.error.HTTPError(g.API,429,"",{},None)
        r=g.inspect_urls([U,V],g.DOMAIN,"fixture",limit)
        self.assertEqual(list(r),[U])
        self.assertEqual(r[U]["status"],"조회 실패")

    def test_exports(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            file=folder/"test.xlsx"
            w=Workbook()
            w.active.append(["날짜","페이지 수"])
            table=w.create_sheet()
            table.append(["URL","마지막 크롤링"])
            table.append([U,"2026-12-26"])
            w.save(file)
            r={}
            g.import_export(file,"색인됨","유효",r)
            self.assertEqual(r[U]["crawl"],"2026-12-26")
            archive=folder/"drilldown.zip"
            with zipfile.ZipFile(archive,"w") as z:
                z.writestr("example.csv","URL,Last crawled\n"+U+"?v=1,2026-12-27\n"+V+",2026-12-25\n")
            g.import_export(archive,"제외","중복",r)
            self.assertEqual(r[U]["status"],"색인됨")
            self.assertEqual(r[V]["status"],"제외")
            csv=folder/"url.csv"
            csv.write_text("URL\n"+U,encoding="utf-8-sig")
            g.import_export(csv,"제외","사유",r)
            self.assertEqual(r[U]["status"],"자료 충돌")
            self.assertTrue(g.safe(" =1+1").startswith("'"))
            csv.write_text("URL\nhttps://travelweatherfairy.com/",encoding="utf-8")
            with self.assertRaises(ValueError):g.import_export(csv,"색인됨","",r)

    def test_batch(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp)
            (d/"map.xml").write_bytes(XML)
            files=[]
            for u in (U,V):
                rows=g.compare([U,V],{u:dict(status="색인됨",source="URL 검사")},{})
                files.append(d/(g.save(rows,d,"URL Inspection")+".json"))
            with patch.object(g,"OUT",d),patch.object(sys,"argv",["tool","--sitemap",str(d/"map.xml"),"--batch",str(files[0]),"--batch",str(files[1])]):
                g.main()
            combined=next(p for p in d.glob("*.json") if p not in files)
            self.assertEqual([r["status"] for r in json.loads(combined.read_text())["rows"]],["색인됨"]*2)


if __name__=="__main__": unittest.main()
