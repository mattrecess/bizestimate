"""Florida property pilot: downloads three counties' 2026 final tax roll (NAL) from the Florida DOR data portal,
matches parcels to our Florida businesses by street address + ZIP, and prints match rates. Counts only: no names,
addresses or values of any company or person are printed, and nothing is written to the database."""
import csv, io, json, os, re, statistics, urllib.parse, urllib.request, zipfile
from collections import Counter, defaultdict
import psycopg

UA = {"User-Agent": "SeeBITDA open-data loader", "Accept": "application/json;odata=verbose"}
SITE = "https://floridarevenue.com"
FOLDER = "/property/dataportal/Documents/PTO Data Portal/Tax Roll Data Files/NAL/2026F"
COUNTIES = ["Orange", "Hillsborough", "Duval"]
csv.field_size_limit(10**8)

def fetch(u, timeout=300):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout) as r:
        return r.read()

api = f"{SITE}/property/dataportal/_api/web/GetFolderByServerRelativeUrl('{urllib.parse.quote(FOLDER)}')/Files"
files = json.loads(fetch(api, 120))["d"]["results"]
print(f"NAL 2026F folder: {len(files)} files, e.g. {[f['Name'] for f in files[:3]]}")

SUFFIX = {"STREET": "ST", "AVENUE": "AVE", "ROAD": "RD", "DRIVE": "DR", "BOULEVARD": "BLVD", "LANE": "LN", "COURT": "CT",
          "PLACE": "PL", "PARKWAY": "PKWY", "HIGHWAY": "HWY", "CIRCLE": "CIR", "TERRACE": "TER", "TRAIL": "TRL", "WAY": "WAY",
          "NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W", "NORTHEAST": "NE", "NORTHWEST": "NW", "SOUTHEAST": "SE",
          "SOUTHWEST": "SW", "SUITE": "STE"}
def addr_key(a, z):
    if not a or not z: return None
    a = a.upper().split(",")[0]
    a = re.split(r"\s(?:STE|SUITE|UNIT|APT|BLDG|#)\s*\S*", " " + a)[0]
    a = re.sub(r"[^A-Z0-9 ]", " ", a)
    w = [SUFFIX.get(t, t) for t in a.split()]
    if not w or not w[0][0].isdigit(): return None
    return " ".join(w) + "|" + str(z)[:5]

STOP = {"LLC", "INC", "CORP", "CORPORATION", "CO", "COMPANY", "THE", "LTD", "LP", "LLP", "PA", "PLLC", "OF", "AND", "GROUP",
        "HOLDINGS", "PROPERTIES", "PROPERTY", "INVESTMENTS", "ENTERPRISES", "REALTY", "TRUST", "TRUSTEE", "TR"}
def toks(n): return {t for t in re.sub(r"[^A-Z0-9 ]", " ", (n or "").upper()).split() if t not in STOP and len(t) > 1}
def name_match(biz, owner):
    a, b = toks(biz), toks(owner)
    return bool(a and b) and len(a & b) / min(len(a), len(b)) >= 0.6

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '10min'")
    cur.execute("""select id, name, address, zip, indexable from businesses
                   where state = 'FL' and not is_individual and coalesce(est_method, '') <> 'branch' and coalesce(address, '') <> ''""")
    biz = cur.fetchall()
by_key = defaultdict(list)
for i, n, a, z, ix in biz:
    k = addr_key(a, z)
    if k: by_key[k].append((n, ix))
print(f"Florida businesses with a usable street address: {sum(len(v) for v in by_key.values()):,} at {len(by_key):,} addresses")

grand = Counter()
for county in COUNTIES:
    f = next((f for f in files if county.lower() in f["Name"].lower()), None)
    if not f: print(f"{county}: no file found"); continue
    raw = fetch(SITE + urllib.parse.quote(f["ServerRelativeUrl"]), 900)
    z = zipfile.ZipFile(io.BytesIO(raw)); inner = z.namelist()[0]
    rows = csv.DictReader(io.TextIOWrapper(z.open(inner), encoding="latin-1"))
    if county == COUNTIES[0]: print("columns:", ", ".join(rows.fieldnames[:80]))
    parcels = defaultdict(list); n = 0
    for r in rows:
        n += 1
        k = addr_key(r.get("PHY_ADDR1"), r.get("PHY_ZIPCD"))
        if k and k in by_key: parcels[k].append(r)
    c = Counter(); years = []
    zips = {k.split("|")[1] for k in parcels} | set()
    county_keys = [k for k in by_key if any(p.get("PHY_ZIPCD", "")[:5] == k.split("|")[1] for p in parcels.get(k, []))]
    for k, ps in parcels.items():
        for name, ix in by_key[k]:
            c["matched businesses"] += 1
            if ix: c["matched (indexable pages)"] += 1
            solo = len(by_key[k]) == 1
            c["only business at the address" if solo else "shares the address (multi-tenant)"] += 1
            uc = (ps[0].get("DOR_UC") or "000").zfill(3)
            c["use: residential" if uc < "010" else "use: commercial" if uc < "040" else "use: industrial" if uc < "050" else "use: other"] += 1
            owner = next((p for p in ps if name_match(name, p.get("OWN_NAME"))), None)
            if owner:
                c["OWNER NAME MATCHES BUSINESS (owns its building)"] += 1
                if ix: c["  ...of them indexable pages"] += 1
                y = int(owner.get("SALE_YR1") or 0)
                if y: years.append(y)
                if y and y <= 1996: c["  ...last sale 30+ years ago"] += 1
            elif solo:
                o = (ps[0].get("OWN_NAME") or "").upper()
                c["solo, owner is a trust" if re.search(r"\bTR(UST|USTEE)?\b", o) else
                  "solo, owner is another company" if re.search(r"\b(LLC|INC|CORP|LTD|LP|CO)\b", o) else "solo, owner looks like a person"] += 1
    print(f"\n== {county}: {n:,} parcels in the roll; {len(parcels):,} business addresses matched")
    for k2, v in c.items(): print(f"  {k2:52} {v:>8,}")
    if years: print(f"  median last-sale year of owned buildings: {int(statistics.median(years))}")
    grand.update(c)
print("\n== three counties together")
for k2, v in grand.items(): print(f"  {k2:52} {v:>8,}")
