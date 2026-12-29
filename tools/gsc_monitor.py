"""Daily Search Console check: clicks and impressions against the last 4 weeks, sitemap errors, and whether
sample pages are indexed. Prints totals only (the log is public). Exits 1 on a problem, so GitHub emails the
repository owner about the failed run.

Signs in as a Google service account that is a user on the Search Console property: keyless through GitHub's
identity (Workload Identity Federation, set up by the workflow's auth step), or with a GSC_SERVICE_ACCOUNT_JSON key.
GSC_SITE picks the property; by default it tries sc-domain:seebitda.com, then https://www.seebitda.com/."""
import datetime as dt
import json
import os
import statistics
import sys
import urllib.parse

import google.auth
from google.auth.transport.requests import AuthorizedSession
from google.oauth2 import service_account

API = "https://searchconsole.googleapis.com/webmasters/v3"
INSPECT = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect"
SAMPLES = ["https://www.seebitda.com/", "https://www.seebitda.com/texas", "https://www.seebitda.com/research",
           "https://www.seebitda.com/likely-to-sell", "https://www.seebitda.com/texas/county/harris-county"]
DROP = 0.5        # alert when the last day is under half the 28-day median ...
MIN_MEDIAN = 30   # ... and the median is big enough to mean something

problems = []
SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly"]
key = os.environ.get("GSC_SERVICE_ACCOUNT_JSON", "").strip()
if key:
    creds = service_account.Credentials.from_service_account_info(json.loads(key), scopes=SCOPES)
else:
    try:
        creds, _ = google.auth.default(scopes=SCOPES)   # keyless: the workflow's google-github-actions/auth step
    except Exception as e:  # noqa: BLE001
        print(f"No Google sign-in available ({type(e).__name__}); see docs/search-console-monitoring.md")
        sys.exit(1)
s = AuthorizedSession(creds)

sites = [x for x in [os.environ.get("GSC_SITE", "").strip()] if x] or ["sc-domain:seebitda.com", "https://www.seebitda.com/"]
have = {e["siteUrl"] for e in s.get(f"{API}/sites").json().get("siteEntry", [])}
site = next((x for x in sites if x in have), None)
if not site:
    print(f"The service account can't see the property. It sees: {sorted(have) or 'nothing'}")
    sys.exit(1)
enc = urllib.parse.quote(site, safe="")
print(f"property: {site}")

# Clicks and impressions by day (Search Console data runs about 2-3 days behind).
end = dt.date.today() - dt.timedelta(days=2)
r = s.post(f"{API}/sites/{enc}/searchAnalytics/query",
           json={"startDate": str(end - dt.timedelta(days=31)), "endDate": str(end), "dimensions": ["date"], "rowLimit": 100}).json()
rows = {x["keys"][0]: x for x in r.get("rows", [])}
days = sorted(rows)
if days:
    last = rows[days[-1]]
    prior = [rows[d]["impressions"] for d in days[:-1]][-28:]
    med = statistics.median(prior) if prior else 0
    print(f"last day {days[-1]}: {int(last['clicks'])} clicks, {int(last['impressions'])} impressions, "
          f"avg position {last['position']:.1f} (28-day median impressions {med:.0f})")
    print("last 7 days:", " ".join(f"{d[5:]}={int(rows[d]['impressions'])}/{int(rows[d]['clicks'])}" for d in days[-7:]),
          "(impressions/clicks)")
    if med >= MIN_MEDIAN and last["impressions"] < DROP * med:
        problems.append(f"impressions fell to {int(last['impressions'])} from a median of {med:.0f}")
else:
    print("no search data in the last month")

# Sitemaps: errors, warnings, and whether Google has read them lately.
for sm in s.get(f"{API}/sites/{enc}/sitemaps").json().get("sitemap", []):
    sub = sum(int(c.get("submitted", 0)) for c in sm.get("contents", []))
    idx = sum(int(c.get("indexed", 0) or 0) for c in sm.get("contents", []))
    read = sm.get("lastDownloaded", "never")[:10]
    print(f"sitemap {sm['path'].replace('https://www.seebitda.com', '')}: {sub:,} submitted, read {read}, "
          f"errors {sm.get('errors', 0)}, warnings {sm.get('warnings', 0)}" + (f", indexed {idx:,}" if idx else ""))
    if int(sm.get("errors", 0)):
        problems.append(f"sitemap {sm['path']} has {sm['errors']} errors")
    if read != "never" and (dt.date.today() - dt.date.fromisoformat(read)).days > 10:
        problems.append(f"Google hasn't read {sm['path']} since {read}")

# Sample pages: indexed or not, and when Google last crawled them.
indexed = 0
for u in SAMPLES:
    res = s.post(INSPECT, json={"inspectionUrl": u, "siteUrl": site}).json()
    ir = res.get("inspectionResult", {}).get("indexStatusResult", {})
    state = ir.get("coverageState", res.get("error", {}).get("message", "unknown"))
    indexed += ir.get("verdict") == "PASS"
    print(f"page {u.replace('https://www.seebitda.com', '') or '/'}: {state}; last crawled {ir.get('lastCrawlTime', 'never')[:10]}")
if indexed == 0:
    problems.append("none of the sample pages is indexed")

if problems:
    print("\nPROBLEMS:\n- " + "\n- ".join(problems))
    sys.exit(1)
print("\nAll clear.")
