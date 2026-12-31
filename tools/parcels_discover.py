"""Phase 2 property sources (WI, MA, NC, MT, NJ): download links, file sizes and field names from the official open-data
pages and services. Small requests only; no data files are downloaded. Prints links and field names only."""
import json, re, urllib.request, urllib.parse
UA = {"User-Agent": "SeeBITDA open-data loader"}
def get(u, n=400000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            return r.status, r.read(n).decode("utf-8", "replace"), dict(r.headers)
    except Exception as e:
        return str(e)[:90], "", {}
def head(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA, method="HEAD"), timeout=60) as r:
            return r.status, r.headers.get("Content-Length")
    except Exception as e:
        return str(e)[:90], None
def page_links(u, pat):
    st, h, _ = get(u); print(f"\nPAGE {u} -> {st}")
    seen = []
    for href in re.findall(r'href="([^"]+)"', h):
        full = urllib.parse.urljoin(u, href.replace("&amp;", "&"))
        if re.search(pat, full, re.I) and full not in seen: seen.append(full)
    for l in seen[:25]: print("   ", l)
def fields(u):
    st, h, _ = get(u + ("&" if "?" in u else "?") + "f=json")
    try:
        j = json.loads(h); print(f"\nFIELDS {u} -> {j.get('name')}: " + ", ".join(f["name"] for f in j.get("fields", []))[:1500])
    except Exception:
        print(f"\nFIELDS {u} -> {st} (not json)")

# Wisconsin
print("WI zip:", head("https://web.s3.wisc.edu/parcels/v11_parcels/V11.0.0_Wisconsin_Parcels_2025_10.3_Compressed.zip"))
page_links("https://www.sco.wisc.edu/parcels/data", r"\.zip|parcels/v1|county")
fields("https://services3.arcgis.com/n6uYoouQZW75n5WI/ArcGIS/rest/services/Wisconsin_Statewide_Parcels/FeatureServer/0")
# Massachusetts
page_links("https://www.mass.gov/info-details/massgis-data-property-tax-parcels", r"\.zip|\.gdb|download|s3|statewide")
# North Carolina
page_links("https://www.nconemap.gov/pages/parcels", r"\.zip|download|parcel")
fields("https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/MapServer/1")
# Montana
page_links("https://www.msl.mt.gov/geoinfo/msdi/cadastral", r"\.zip|\.gdb|ftp|download|cadastral|dictionary")
fields("https://gisservice.mt.gov/ArcGIS/rest/services/msdi_cadastral_map_v1/MapServer/1")
# New Jersey
page_links("https://nj.gov/njgin/edata/parcels/index.html", r"\.zip|\.gdb|download|modiv|mod-iv|parcel")
fields("https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/ArcGIS/rest/services/Parcels_MODIV_NJ_WM/FeatureServer/0")
