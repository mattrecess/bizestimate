"""NJ open-data items (ArcGIS Online): title, type, size and name, to pick the MOD-IV / parcels download. Metadata only."""
import json, urllib.request
UA = {"User-Agent": "SeeBITDA open-data loader"}
for i in ["102a9bf3c6da4ca3b9b31f831a1e9f72", "406cf6860390467d9f328ed19daa359d", "2156642a93584c6b8eec0498fdd73e76",
          "1a4be6af7e8d4a1b5f5a3c8fc7ec0d3b"]:
    try:
        j = json.loads(urllib.request.urlopen(urllib.request.Request(
            f"https://www.arcgis.com/sharing/rest/content/items/{i}?f=json", headers=UA), timeout=60).read())
        print(i, "|", j.get("title"), "|", j.get("type"), "|", j.get("name"), "|", f"{(j.get('size') or 0)/1e6:.0f} MB", "|",
              (j.get("licenseInfo") or "")[:200].replace("\n", " "))
    except Exception as e:
        print(i, "ERR", str(e)[:80])
