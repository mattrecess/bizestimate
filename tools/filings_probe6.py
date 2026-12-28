"""Read state download pages (Iowa, Arkansas, Alaska, a states list) for bulk business-entity files. Page text only."""
import html
import re
import urllib.request
UA = {"User-Agent": "Mozilla/5.0 (compatible; seebitda-etl/1.0)"}
PAGES = ["https://entitycheck.org/resources/state-business-data-downloads/",
         "https://portal.arkansas.gov/service/ar-corp-bulk-data-download/",
         "https://catalog.data.gov/dataset/active-iowa-business-entities",
         "https://data.iowa.gov/catalog/dataset/554",
         "https://www.commerce.alaska.gov/web/cbpl/corporations",
         "https://www.sos.ky.gov/bus/Pages/Bulk-Data-Service.aspx"]
for url in PAGES:
    try:
        raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        print(url, "ERROR", e); continue
    links = sorted({h for h in re.findall(r'href="([^"]+)"', raw) if re.search(r"(download|\.csv|\.zip|\.json|api/|resource|bulk|dataset)", h, re.I)})
    text = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style).*?</\1>", "", raw))))
    print("=====", url, "\nLINKS:", " ".join(links[:60]), "\nTEXT:", text[:7000])
