"""Texas Comptroller open data: franchise taxpayers and sales-tax permit holders (start dates). Public metadata only."""
import json
import urllib.parse
import urllib.request
UA = {"User-Agent": "seebitda-etl/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.loads(r.read())


for q in ("franchise tax", "sales tax permit", "officers directors", "taxpayer"):
    res = get(f"https://api.us.socrata.com/api/catalog/v1?domains=data.texas.gov&q={urllib.parse.quote(q)}&only=dataset&limit=8")
    for r in res.get("results", []):
        x = r["resource"]
        print(f"{x['id']} | {x['name']} | {', '.join(x.get('columns_field_name', []))[:300]}")
for ds in ("9cir-efmm", "jrea-zgmq"):
    try:
        m = get(f"https://data.texas.gov/api/views/{ds}.json")
        n = get(f"https://data.texas.gov/resource/{ds}.json?$select=count(*)")
        print(f"{ds} '{m['name']}' rows {n}: {', '.join(c['fieldName'] for c in m['columns'] if not c['fieldName'].startswith(':'))}")
    except Exception as e:  # noqa: BLE001
        print(ds, e)
