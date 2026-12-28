"""Which state open-data portals publish business-registration files (formation date, officers/agents)?
Socrata catalog search per portal: dataset id, name, rows, columns. Public metadata only."""
import json
import urllib.parse
import urllib.request

PORTALS = {"CO": "data.colorado.gov", "NY": "data.ny.gov", "OR": "data.oregon.gov", "IA": "data.iowa.gov",
           "CT": "data.ct.gov", "WA": "data.wa.gov", "TX": "data.texas.gov", "MD": "opendata.maryland.gov",
           "DE": "data.delaware.gov", "VT": "data.vermont.gov", "NJ": "data.nj.gov", "MO": "data.mo.gov",
           "PA": "data.pa.gov", "UT": "opendata.utah.gov", "HI": "data.hawaii.gov", "KY": "data.ky.gov"}
UA = {"User-Agent": "seebitda-etl/1.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return json.loads(r.read())


for st, dom in PORTALS.items():
    for q in ("business entities", "corporations", "business registry"):
        try:
            res = get(f"https://api.us.socrata.com/api/catalog/v1?domains={dom}&q={urllib.parse.quote(q)}&only=dataset&limit=4")
        except Exception as e:  # noqa: BLE001
            print(f"{st} {dom}: catalog error {e}"); break
        for r in res.get("results", []):
            x = r["resource"]
            name = x["name"]
            if not any(w in name.lower() for w in ("business", "corporat", "entit", "registr", "principal", "agent", "officer")):
                continue
            cols = x.get("columns_field_name", [])
            print(f"{st} {dom}/{x['id']} | {name} | updated {x.get('data_updated_at', '')[:10]} | cols: {', '.join(cols)[:400]}")
        print("-")
