"""Columns, row counts and role values for the chosen state registration datasets. Public metadata only; no names."""
import json
import urllib.parse
import urllib.request
UA = {"User-Agent": "seebitda-etl/1.0"}
SETS = {"CO main": ("data.colorado.gov", "4ykn-tg5h", None), "NY": ("data.ny.gov", "n9v6-gdp6", None),
        "OR": ("data.oregon.gov", "tckn-sxa6", "associated_name_type"), "CT master": ("data.ct.gov", "n7gp-d28j", "status"),
        "CT principals": ("data.ct.gov", "ka36-64k6", "designation"), "PA": ("data.pa.gov", "xvd7-5r2c", "party_type"),
        "IA": ("mydata.iowa.gov", "ez5t-3qay", None), "CO agents?": ("data.colorado.gov", "casm-dbbj", None)}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.loads(r.read())


for label, (dom, ds, role) in SETS.items():
    try:
        meta = get(f"https://{dom}/api/views/{ds}.json")
        cols = [c["fieldName"] for c in meta.get("columns", []) if not c["fieldName"].startswith(":")]
        n = get(f"https://{dom}/resource/{ds}.json?$select=count(*)")[0]
        print(f"{label} {dom}/{ds} '{meta.get('name')}' rows={n}")
        print("   cols:", ", ".join(cols))
        if role:
            vals = get(f"https://{dom}/resource/{ds}.json?" + urllib.parse.urlencode({"$select": f"{role}, count(*)", "$group": role, "$order": "count(*) desc", "$limit": 15}))
            print("   roles:", "; ".join(f"{v.get(role)}={list(v.values())[-1]}" for v in vals))
    except Exception as e:  # noqa: BLE001
        print(f"{label} {dom}/{ds}: error {e}")
