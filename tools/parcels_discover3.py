"""Phase 2 sources, third look: raw folder listing for Montana, NC open-data page, NJ item ids. Links and ids only."""
import re, urllib.request
UA = {"User-Agent": "SeeBITDA open-data loader"}
def raw(u, n=600000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            return r.read(n).decode("utf-8", "replace")
    except Exception as e:
        return "ERR " + str(e)[:90]
h = raw("https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/")
print("MT statewide listing:", re.sub(r"<[^>]+>", " ", h)[:1500].split())
h = raw("https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Custer/")
print("MT county listing:", re.sub(r"<[^>]+>", " ", h)[:800].split())
h = raw("https://assets.nconemap.gov/pages/hub/ncom-od-parcels-dd.htm")
print("NC od page urls:", sorted(set(re.findall(r'https?://[^"\'\s<>\\)]+', h)))[:40])
for u in ["https://njogis-newjersey.opendata.arcgis.com/documents/property-tax-list-mod-iv-of-nj-fgdb-download/about",
          "https://njogis-newjersey.opendata.arcgis.com/documents/newjersey::parcels-and-mod-iv-composite-of-nj-download/about"]:
    print("NJ ids:", u.split("/")[-2], sorted(set(re.findall(r"\b[0-9a-f]{32}\b", raw(u))))[:6])
