"""Send the county hub pages and /research to IndexNow (Bing and others), from the live pages sitemap. Status only."""
import json
import os
import re
import sys
import urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
from indexnow import ENDPOINT, KEY, SITE  # noqa: E402
with urllib.request.urlopen(urllib.request.Request(f"{SITE}/sitemaps/pages", headers={"User-Agent": "seebitda-etl/1.0"}), timeout=120) as r:
    locs = re.findall(r"<loc>([^<]+)</loc>", r.read().decode())
urls = [u for u in locs if "/county/" in u or u.endswith("/research")][:10000]
body = json.dumps({"host": SITE.split("//", 1)[1], "key": KEY, "keyLocation": f"{SITE}/indexnow.txt", "urlList": urls}).encode()
req = urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
with urllib.request.urlopen(req, timeout=60) as r:
    print(f"IndexNow: {len(urls)} county and research pages, HTTP {r.status}")
