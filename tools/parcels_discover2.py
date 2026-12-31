"""Phase 2 sources, second look: Montana statewide folder, NC download page, NJ parcels page. Links only."""
import re, urllib.request, urllib.parse
UA = {"User-Agent": "SeeBITDA open-data loader"}
def links(u, pat=r"."):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            h = r.read(600000).decode("utf-8", "replace"); st = r.status
    except Exception as e:
        print(f"\nPAGE {u} -> {str(e)[:90]}"); return
    print(f"\nPAGE {u} -> {st}")
    seen = []
    for href in re.findall(r'(?:href|src)="([^"]+)"', h) + re.findall(r'https?://[^"\'\s<>]+\.(?:zip|gdb|csv)', h):
        full = urllib.parse.urljoin(u, href.replace("&amp;", "&"))
        if re.search(pat, full, re.I) and full not in seen: seen.append(full)
    for l in seen[:40]: print("   ", l)
links("https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/", r"\.zip|\.gdb|\.csv|\.txt")
links("https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Documentation/", r"\.pdf|\.xlsx|\.csv|dictionary")
links("https://assets.nconemap.gov/pages/hub/ncom-parcels-dd.htm", r"\.zip|parcel|download")
links("https://nj.gov/njgin/edata/parcels/", r"\.zip|\.gdb|download|modiv|mod-iv")
