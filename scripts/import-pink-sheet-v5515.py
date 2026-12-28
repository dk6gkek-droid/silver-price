#!/usr/bin/env python3
"""Read the official monthly workbook. Output only to a private path; no network or deployment."""
import argparse
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import zipfile
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
SERIES = {
    "AL": ("Aluminum", "($/mt)", "metric ton", "Aluminum (LME)", "LME settlement price, primary high-grade ingots"),
    "NI": ("Nickel", "($/mt)", "metric ton", "Nickel (LME)", "LME settlement price, cathodes"),
    "ZN": ("Zinc", "($/mt)", "metric ton", "Zinc (LME)", "LME settlement price, high-grade zinc"),
    "OIL_AVG": ("Crude oil, average", "($/bbl)", "barrel", "Crude oil, average spot", "Equal-weight average of Brent, Dubai and WTI spot prices"),
}
SOURCE_URL = "https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Historical-Data-Monthly.xlsx"
CATALOG = "https://datacatalog.worldbank.org/search/dataset/0038238/commodity-prices-history-and-projections"
# Starting 2005 avoids the aluminum/nickel price-concept break. Max ~25 years in this pilot.
START = "2005-01"
MISSING = (None, "", "…", "...", "..")
MONTHS = {m: i for i,m in enumerate("January February March April May June July August September October November December".split(), 1)}

def monthnum(month):
    return int(month[:4])*12+int(month[5:])-1

def monthtext(n):
    return f"{n//12:04d}-{n%12+1:02d}"

def publication(value):
    m = re.fullmatch(r"Updated on ([A-Za-z]+) (\d{1,2}), (\d{4})", str(value).strip())
    if not m or m[1] not in MONTHS:
        raise ValueError("workbook release date missing or changed")
    return dt.date(int(m[3]),MONTHS[m[1]],int(m[2]))

def inspect_workbook(path, today=None):
    today = today or dt.datetime.now(dt.timezone.utc).date()
    if path.stat().st_size > 10_000_000:
        raise ValueError("workbook too large")
    with zipfile.ZipFile(path) as z:
        if len(z.infolist())>500 or sum(x.file_size for x in z.infolist())>80_000_000:
            raise ValueError("workbook expanded size too large")
    w = load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        if "Monthly Prices" not in w.sheetnames or "Description" not in w.sheetnames:
            raise ValueError("missing named source sheets")
        s = w["Monthly Prices"]
        if s.max_row>2000 or s.max_column>150:
            raise ValueError("unexpected sheet size")
        rows = list(s.values)
        if rows[0][0] != "World Bank Commodity Price Data (The Pink Sheet)" or "nominal US dollars" not in str(rows[1][0]):
            raise ValueError("unexpected workbook basis")
        released = publication(rows[3][0])
        if released>today:
            raise ValueError("future source edition")
        end = monthtext(monthnum(released.isoformat()[:7])-1)
        if end<START: raise ValueError("old source edition")
        names, units = rows[4],rows[5]
        desc = list(w["Description"].values)
        columns, providers = {},{}
        for key,(name,unit,_,prefix,_) in SERIES.items():
            idx = [i for i,x in enumerate(names) if isinstance(x,str) and x.strip()==name]
            if len(idx)!=1 or units[idx[0]]!=unit:
                raise ValueError(f"header/unit mismatch: {key}")
            columns[key]=idx[0]
            d = [r for r in desc if len(r)>19 and isinstance(r[1],str) and r[1].strip().startswith(prefix) and isinstance(r[19],str) and r[19].strip()]
            if len(d)!=1:
                raise ValueError(f"source metadata missing/ambiguous: {key}")
            providers[key] = d[0][19].strip()
            if key in ("AL","NI") and "settlement price beginning 2005" not in d[0][1]:
                raise ValueError(f"benchmark break needs re-review: {key}")
        selected={key:[] for key in SERIES}
        seen=set()
        for row in rows[6:]:
            label=row[0]
            if label in MISSING:
                if any(row[i] not in MISSING for i in columns.values()):
                    raise ValueError("undated price row")
                continue
            if not isinstance(label,str) or not re.fullmatch(r"\d{4}M(0[1-9]|1[0-2])",label):
                raise ValueError("unexpected monthly date")
            period=label.replace("M","-")
            if period in seen: raise ValueError("duplicate month")
            seen.add(period)
            if period>end: raise ValueError("uncompleted or future observation")
            if period<START: continue
            for key,i in columns.items():
                value=row[i]
                if type(value) not in (int,float) or not math.isfinite(value) or value<=0:
                    raise ValueError(f"missing or invalid observation: {key}/{period}")
                selected[key].append({"period":period,"price":value})
        expected=[monthtext(i) for i in range(monthnum(START),monthnum(end)+1)]
        if any([r["period"] for r in series]!=expected for series in selected.values()):
            raise ValueError("noncontiguous, incomplete or unsorted selected periods")
        sha=hashlib.sha256(path.read_bytes()).hexdigest()
        data={"schema":"pink-sheet-v5515","sourceUrl":SOURCE_URL,"catalogUrl":CATALOG,"sourceDate":released.isoformat(),
              "sha256":sha,"from":START,"to":end,"series":{key:{"unit":SERIES[key][2],"providers":providers[key],"rows":selected[key]} for key in SERIES}}
        return data
    finally:
        w.close()

def private_write(path, data):
    target=path.resolve()
    if target.is_relative_to(ROOT) and not target.is_relative_to(ROOT/"private-data"):
        raise ValueError("output must be outside repository or inside ignored private-data/")
    target.parent.mkdir(parents=True,exist_ok=True)
    # Refuse overwrite, world-readable files, or any silent publication.
    fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,"w",encoding="utf-8") as f:json.dump(data,f,ensure_ascii=False,separators=(",",":"),allow_nan=False)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("workbook",type=Path)
    p.add_argument("--private-output",type=Path,help="optional private normalized JSON; never commit/upload before rights review")
    args=p.parse_args()
    data=inspect_workbook(args.workbook)
    if args.private_output:private_write(args.private_output,data)
    # Audit only: no price values or series in stdout.
    print(json.dumps({"sourceDate":data["sourceDate"],"sha256":data["sha256"],"from":data["from"],"to":data["to"],
                      "counts":{k:len(v["rows"]) for k,v in data["series"].items()},"providers":{k:v["providers"] for k,v in data["series"].items()}},ensure_ascii=False))
if __name__=="__main__":main()
