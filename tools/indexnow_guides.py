"""Send the guides to IndexNow (Bing and others). Status only."""
import json
import os
import sys
import urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
from indexnow import ENDPOINT, KEY, SITE  # noqa: E402
urls = [f"{SITE}/guides", f"{SITE}/guides/industries-likely-to-sell", f"{SITE}/guides/find-off-market-businesses", f"{SITE}/likely-to-sell", f"{SITE}/pro"]
body = json.dumps({"host": SITE.split("//", 1)[1], "key": KEY, "keyLocation": f"{SITE}/indexnow.txt", "urlList": urls}).encode()
with urllib.request.urlopen(urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"}), timeout=60) as r:
    print(f"IndexNow: {len(urls)} pages, HTTP {r.status}")
