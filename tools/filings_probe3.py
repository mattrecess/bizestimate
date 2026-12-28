"""More state registration datasets: nationwide Socrata catalog search, plus direct checks. Public metadata only."""
import json
import urllib.parse
import urllib.request
UA = {"User-Agent": "seebitda-etl/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.loads(r.read())


seen = set()
for q in ("active business entities", "corporations active", "business registrations secretary of state", "registered businesses",
          "business entity officers", "llc filings", "business licenses"):
    try:
        res = get(f"https://api.us.socrata.com/api/catalog/v1?q={urllib.parse.quote(q)}&only=dataset&limit=40")
    except Exception as e:  # noqa: BLE001
        print("catalog error", e); continue
    for r in res.get("results", []):
        x, dom = r["resource"], r["metadata"]["domain"]
        if x["id"] in seen or not x.get("page_views", {}).get("page_views_total", 1):
            continue
        seen.add(x["id"])
        cols = ", ".join(x.get("columns_field_name", []))
        if any(w in cols for w in ("date", "formed", "registr", "incorp")) and any(w in cols for w in ("name",)):
            print(f"{dom}/{x['id']} | {x['name']} | updated {x.get('data_updated_at', '')[:10]} | {cols[:250]}")
for dom, ds in (("data.iowa.gov", "ez5t-3qay"), ("opendata.utah.gov", "vttr-9mvq"), ("data.wa.gov", "f9jk-mm39")):
    try:
        m = get(f"https://{dom}/api/views/{ds}.json")
        print(f"DIRECT {dom}/{ds} '{m.get('name')}' cols: {', '.join(c['fieldName'] for c in m.get('columns', []))[:300]}")
    except Exception as e:  # noqa: BLE001
        print(f"DIRECT {dom}/{ds}: {e}")
