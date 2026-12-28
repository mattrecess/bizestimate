"""Send every launched state's page and Top 100 page to IndexNow (Bing and others). Status only."""
import json
import os
import sys
import urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
from indexnow import ENDPOINT, KEY, SITE  # noqa: E402
import states  # noqa: E402
LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
slug = lambda st: states.name(st).lower().replace(" ", "-")  # noqa: E731
urls = [f"{SITE}/{slug(st)}" for st in LAUNCHED] + [f"{SITE}/{slug(st)}/top-100" for st in LAUNCHED]
body = json.dumps({"host": SITE.split("//", 1)[1], "key": KEY, "keyLocation": f"{SITE}/indexnow.txt", "urlList": urls}).encode()
req = urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
with urllib.request.urlopen(req, timeout=60) as r:
    print(f"IndexNow: {len(urls)} state and Top 100 pages, HTTP {r.status}")
