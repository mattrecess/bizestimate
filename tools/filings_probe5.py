"""Texas franchise and sales-tax datasets: full columns and row counts. Public metadata only."""
import json
import urllib.request
UA = {"User-Agent": "seebitda-etl/1.0"}
for ds in ("9cir-efmm", "jrea-zgmq"):
    with urllib.request.urlopen(urllib.request.Request(f"https://data.texas.gov/api/views/{ds}.json", headers=UA), timeout=120) as r:
        m = json.loads(r.read())
    with urllib.request.urlopen(urllib.request.Request(f"https://data.texas.gov/resource/{ds}.json?$select=count(*)", headers=UA), timeout=300) as r:
        n = json.loads(r.read())
    print(ds, m["name"], n)
    print("  ", ", ".join(c["fieldName"] for c in m["columns"] if not c["fieldName"].startswith(":")))
