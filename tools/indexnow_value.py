"""Submits the industry value pages (from our own pages sitemap) to IndexNow."""
import json, re, sys, urllib.request
sys.path.insert(0, "etl")
from indexnow import ENDPOINT, KEY, SITE
sm = urllib.request.urlopen(f"{SITE}/sitemaps/pages", timeout=60).read().decode()
urls = [u for u in re.findall(r"<loc>([^<]+)</loc>", sm) if "/value-my-business" in u]
body = json.dumps({"host": SITE.split("//")[1], "key": KEY, "keyLocation": f"{SITE}/{KEY}.txt", "urlList": urls}).encode()
r = urllib.request.urlopen(urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json"}), timeout=60)
print(f"IndexNow: {len(urls)} URLs, HTTP {r.status}")
