"""Finds the Florida DOR tax roll data file links (NAL/SDF) on the public data portal. Prints links only."""
import re, urllib.request, urllib.parse
UA = {"User-Agent": "SeeBITDA open-data loader"}
def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except Exception as e:
        return str(e)[:80], ""
seen = set()
def links(u):
    st, h = get(u); print(f"\nPAGE {u} -> {st}, {len(h)} bytes")
    out = []
    for href in re.findall(r'href="([^"]+)"', h):
        full = urllib.parse.urljoin(u, href.replace("&amp;", "&"))
        if re.search(r"(?i)nal|sdf|tax%20roll|taxroll|data%20files|\.zip|user.?guide|dataportal", full) and full not in seen:
            seen.add(full); out.append(full)
    for l in out[:60]: print("  ", l)
    return out
start = ["https://floridarevenue.com/property/dataportal/Pages/default.aspx",
         "https://floridarevenue.com/property/Pages/DataPortal_RequestAssessmentRollGISData.aspx"]
nxt = []
for u in start: nxt += links(u)
for u in [l for l in nxt if re.search(r"(?i)tax%20roll|taxroll|NAL", l) and not l.lower().endswith(".zip")][:6]:
    links(u)
