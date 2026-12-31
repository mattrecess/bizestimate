"""NJ open-data items: where each download link points, and the file size. Metadata only."""
import json, urllib.request
UA = {"User-Agent": "SeeBITDA open-data loader"}
for i in ["102a9bf3c6da4ca3b9b31f831a1e9f72", "406cf6860390467d9f328ed19daa359d"]:
    j = json.loads(urllib.request.urlopen(urllib.request.Request(
        f"https://www.arcgis.com/sharing/rest/content/items/{i}?f=json", headers=UA), timeout=60).read())
    u = j.get("url")
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA, method="HEAD"), timeout=60)
        size = r.headers.get("Content-Length"); final = r.url
    except Exception as e:
        size, final = str(e)[:60], ""
    print(j.get("title"), "|", u, "|", final, "|", size)
