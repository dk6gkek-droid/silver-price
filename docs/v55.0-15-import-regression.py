"""Synthetic workbook tests, no real data in fixtures."""
import importlib.util
import datetime as dt
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from openpyxl import Workbook

spec=importlib.util.spec_from_file_location("importer",Path(__file__).resolve().parents[1]/"scripts/import-pink-sheet-v5515.py")
imp=importlib.util.module_from_spec(spec)
spec.loader.exec_module(imp)

class TestImport(unittest.TestCase):
    def workbook(self, directory, edit=None):
        w=Workbook()
        w.active.title="Mismatch Details"
        s=w.create_sheet("Monthly Prices")
        d=w.create_sheet("Description")
        s.append(["World Bank Commodity Price Data (The Pink Sheet)"])
        s.append(["monthly prices in nominal US dollars, 1960 to present"])
        s.append(["nominal"])
        s.append(["Updated on December 02, 2026"])
        s.append([None]+[v[0] for v in imp.SERIES.values()])
        s.append([None]+[v[1] for v in imp.SERIES.values()])
        for i in range(263):
            s.append([f"{2005+i//12}M{i%12+1:02d}",100+i,101+i,102+i,103+i])
        for i,(key,v) in enumerate(imp.SERIES.items(),1):
            d.cell(i,2,v[3]+(" settlement price beginning 2005" if key in ("AL","NI") else " spot"))
            d.cell(i,20,"Synthetic provider")
        if edit:edit(s,d)
        p=Path(directory)/"fixture.xlsx";w.save(p);return p
    def test_valid(self):
        with TemporaryDirectory() as t:
            data=imp.inspect_workbook(self.workbook(t),dt.date(2026,12,28))
            self.assertEqual(data["to"],"2026-11")
            self.assertTrue(all(len(x["rows"])==263 for x in data["series"].values()))
            p=Path(t)/"normalized.json"
            imp.private_write(p,data)
            with self.assertRaises(FileExistsError):imp.private_write(p,data)
    def test_schema(self):
        for edit in (lambda s,d:setattr(s["B6"],"value","($/kg)"),lambda s,d:setattr(s["B5"],"value","Tin"),lambda s,d:setattr(d["T1"],"value",None),lambda s,d:setattr(s["A4"],"value","Updated on January 02, 2027")):
            with TemporaryDirectory() as t,self.assertRaises(ValueError):imp.inspect_workbook(self.workbook(t,edit),dt.date(2026,12,28))
    def test_data(self):
        for edit in (lambda s,d:setattr(s["B20"],"value",None),lambda s,d:setattr(s["B20"],"value",-1),lambda s,d:setattr(s["A20"],"value",s["A19"].value),lambda s,d:s.delete_rows(20),lambda s,d:s.append(["2026M12",1,2,3,4])):
            with TemporaryDirectory() as t,self.assertRaises(ValueError):imp.inspect_workbook(self.workbook(t,edit),dt.date(2026,12,28))
    def test_output_boundary(self):
        with self.assertRaises(ValueError):imp.private_write(imp.ROOT/"fake.json",{})

if __name__=="__main__":unittest.main(verbosity=2)
