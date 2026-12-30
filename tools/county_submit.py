"""Send the site-wide pages and every state's pages (state, top 100, counties, industries, industry in city) to IndexNow
(Bing and others), from the live sitemaps, 10,000 per request. Status only."""
import json
import os
import re
import sys
import time
import urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
from indexnow import ENDPOINT, KEY, SITE  # noqa: E402


def locs(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "seebitda-etl/1.0"}), timeout=120) as r:
        return re.findall(r"<loc>([^<]+)</loc>", r.read().decode())


maps = [u for u in locs(f"{SITE}/sitemap.xml") if "/sitemaps/state/" in u or u.endswith("/sitemaps/pages")]
urls = [SITE + "/"]
for m in maps:
    urls += locs(m)
urls = list(dict.fromkeys(urls))
print(f"{len(maps)} sitemaps, {len(urls):,} pages")
for i in range(0, len(urls), 10000):
    part = urls[i:i + 10000]
    body = json.dumps({"host": SITE.split("//", 1)[1], "key": KEY, "keyLocation": f"{SITE}/indexnow.txt", "urlList": part}).encode()
    req = urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            print(f"IndexNow batch {i // 10000 + 1}: {len(part):,} pages, HTTP {r.status}")
    except urllib.error.HTTPError as e:
        print(f"IndexNow batch {i // 10000 + 1}: HTTP {e.code}")
    time.sleep(5)
