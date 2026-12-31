"""Property for more states (phase 2): the commercial or industrial building each business sits in, from each state's
official statewide parcel file. Same rules as etl/fl_property.py: homes are left out, owner names are kept only for
companies (never people or trusts), owner_is_business when the owner name matches the business.

States: WI (State Cartographer's Office statewide parcels, V12 2026), MT (Montana State Library cadastral, monthly).
Usage: python property_states.py WI [MT ...]. Prints counts only."""
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from collections import Counter, defaultdict

import psycopg

from fl_property import SCHEMA, addr_key, name_match, num, owner_type
from load import database_url

UA = {"User-Agent": "SeeBITDA open-data loader"}

SOURCES = {
    "WI": dict(url="https://web.s3.wisc.edu/parcels/v12_parcels/V12.0.0_Wisconsin_Parcels_2026_10.3_Uncompressed.zip",
               roll="2026", label="Wisconsin statewide parcel map (2026)"),
    "MT": dict(url="https://ftpgeoinfo.msl.mt.gov/Data/Spatial/MSDI/Cadastral/Parcels/Statewide/MTParcels_GDB.zip",
               roll="2026-12", label="Montana Department of Revenue cadastral data (Dec 2026)"),
}


def ensure_pyogrio():
    try:
        import pyogrio  # noqa: F401
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pyogrio"], check=True)


def download(url, path):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=1800) as r, open(path, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)


class _Rows:
    """Columns read with pyogrio's plain reader (no geopandas): iterate as dicts, index a column by name."""
    def __init__(self, gdb, layer, columns):
        from pyogrio.raw import read
        meta, _, _, data = read(gdb, layer=layer, columns=columns, read_geometry=False)
        self.cols = dict(zip(meta["fields"], data))
        self.n = len(data[0]) if data else 0

    def __len__(self):
        return self.n

    def __getitem__(self, name):
        return self.cols[name]

    def dicts(self):
        names = list(self.cols)
        for vals in zip(*(self.cols[c] for c in names)):
            yield dict(zip(names, vals))


def find_layer(gdb, want):
    import pyogrio
    for name, _ in pyogrio.list_layers(gdb):
        cols = set(pyogrio.read_info(gdb, layer=name)["fields"])
        if want <= cols:
            return name, cols
    raise SystemExit(f"no layer with {sorted(want)} in {gdb}")


def rows_wi(gdb):
    layer, cols = find_layer(gdb, {"SITEADRESS", "OWNERNME1", "PROPCLASS"})
    use = [c for c in ["PARCELID", "OWNERNME1", "SITEADRESS", "ZIPCODE", "PROPCLASS", "ESTFMKVALUE", "CNTASSDVALUE",
                       "LNDVALUE", "IMPVALUE", "GISACRES", "CONAME"] if c in cols]
    df = _Rows(gdb, layer, use)
    print(f"  WI layer {layer}: {len(df):,} parcels", flush=True)
    for r in df.dicts():
        pc = str(r.get("PROPCLASS") or "")
        classes = set(re.findall(r"\d", pc))
        if not classes & {"2", "3"}:          # 2 commercial, 3 manufacturing
            continue
        val = num(r.get("ESTFMKVALUE")) or num(r.get("CNTASSDVALUE"))
        acres = num(r.get("GISACRES"))
        yield dict(parcel=str(r.get("PARCELID") or ""), addr=r.get("SITEADRESS"), zip=str(r.get("ZIPCODE") or "")[:5],
                   use="industrial" if "3" in classes else "commercial", code=pc[:10], value=val, land=num(r.get("LNDVALUE")),
                   land_sqft=acres * 43560 if acres else None, bldg_sqft=None, year=None, buildings=None,
                   owner=r.get("OWNERNME1"))


def rows_mt(gdb):
    layer, cols = find_layer(gdb, {"OwnerName", "AddressLine1", "PropType"})
    use = [c for c in ["PARCELID", "OwnerName", "AddressLine1", "CityStateZip", "PropType", "TotalValue", "TotalLandValue",
                       "TotalBuildingValue", "TotalAcres", "GISAcres"] if c in cols]
    df = _Rows(gdb, layer, use)
    types = Counter(str(t) for t in df["PropType"])
    print(f"  MT layer {layer}: {len(df):,} parcels; property types: {types.most_common(15)}", flush=True)
    for r in df.dicts():
        t = str(r.get("PropType") or "").upper()
        if not re.search(r"COMMERCIAL|INDUSTRIAL|^IC|^VC|^II|^VI", t):
            continue
        m = re.search(r"(\d{5})", str(r.get("CityStateZip") or ""))
        acres = num(r.get("TotalAcres")) or num(r.get("GISAcres"))
        yield dict(parcel=str(r.get("PARCELID") or ""), addr=r.get("AddressLine1"), zip=m.group(1) if m else "",
                   use="industrial" if "INDUSTRIAL" in t or t.startswith(("II", "VI")) else "commercial", code=t[:10],
                   value=num(r.get("TotalValue")), land=num(r.get("TotalLandValue")),
                   land_sqft=acres * 43560 if acres else None, bldg_sqft=None, year=None, buildings=None,
                   owner=r.get("OwnerName"))


READERS = {"WI": rows_wi, "MT": rows_mt}


def load_state(st):
    t0 = time.time()
    src = SOURCES[st]
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("set statement_timeout = '20min'")
        cur.execute(SCHEMA)
        cur.execute("alter table business_property add column if not exists source text")
        cur.execute("""select biz_key, name, address, zip from businesses
                       where state = %s and not is_individual and coalesce(est_method, '') <> 'branch' and coalesce(address, '') <> ''""",
                    (st,))
        by_key = defaultdict(list)
        for bk, n, a, z in cur.fetchall():
            k = addr_key(a, z)
            if k:
                by_key[k].append((bk, n))
        conn.commit()
    print(f"{st}: {sum(len(v) for v in by_key.values()):,} businesses at {len(by_key):,} addresses", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        zpath = os.path.join(tmp, "parcels.zip")
        download(src["url"], zpath)
        print(f"  downloaded {os.path.getsize(zpath) / 1e6:.0f} MB", flush=True)
        zipfile.ZipFile(zpath).extractall(tmp)
        os.remove(zpath)
        gdb = next(os.path.join(dp, d) for dp, dirs, _ in os.walk(tmp) for d in dirs if d.lower().endswith(".gdb"))
        parcels = defaultdict(list)
        kept = 0
        for p in READERS[st](gdb):
            kept += 1
            k = addr_key(p["addr"], p["zip"])
            if k and k in by_key:
                parcels[k].append(p)
    print(f"  {kept:,} commercial/industrial parcels; {len(parcels):,} business addresses matched", flush=True)
    out = {}
    for k, ps in parcels.items():
        for bk, name in by_key[k]:
            own = next((p for p in ps if name_match(name, p["owner"])), None)
            p = own or max(ps, key=lambda p: p["value"] or 0)
            ot = "business" if own else owner_type(p["owner"])
            out[bk] = (bk, st, p["parcel"][:100], None, p["code"], p["use"], p["value"], p["land"], p["land_sqft"],
                       p["bldg_sqft"], p["year"], p["buildings"], ot,
                       (p["owner"] or "").strip()[:200] if ot in ("business", "company", "government") else None,
                       bool(own), len(by_key[k]) - 1, src["roll"], src["label"])
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("set statement_timeout = '20min'")
        cur.execute("create temp table bp_new (like business_property including defaults) on commit drop")
        with cur.copy("""copy bp_new (biz_key, state, parcel_id, county_no, use_code, use_label, just_value, land_value, land_sqft,
                         building_sqft, year_built, buildings, owner_type, owner_company, owner_is_business,
                         businesses_at_address, roll, source) from stdin""") as cp:
            for row in out.values():
                cp.write_row(row)
        cur.execute("delete from business_property where state = %s", (st,))
        cur.execute("""insert into business_property (biz_key, state, parcel_id, county_no, use_code, use_label, just_value, land_value,
                         land_sqft, building_sqft, year_built, buildings, owner_type, owner_company, owner_is_business,
                         businesses_at_address, roll, source)
                       select biz_key, state, parcel_id, county_no, use_code, use_label, just_value, land_value, land_sqft,
                         building_sqft, year_built, buildings, owner_type, owner_company, owner_is_business,
                         businesses_at_address, roll, source from bp_new on conflict (biz_key) do nothing""")
        cur.execute("""select count(*), count(*) filter (where owner_is_business), count(*) filter (where use_label = 'industrial'),
                       count(*) filter (where owner_type = 'company'), count(*) filter (where owner_type in ('individual', 'trust'))
                       from business_property where state = %s""", (st,))
        n, own, ind, comp, person = cur.fetchone()
        cur.execute("""select count(*) from business_property p join businesses b on b.biz_key = p.biz_key
                       where p.state = %s and b.indexable""", (st,))
        ix = cur.fetchone()[0]
        cur.execute("""update business_property set source = 'Florida Department of Revenue property tax roll (' || left(roll, 4) || ')'
                       where state = 'FL' and source is null""")
        conn.commit()
    print(f"{st}: {n:,} businesses matched to a commercial/industrial building ({ix:,} on indexable pages); {own:,} appear to own it; "
          f"{ind:,} industrial; owner another company {comp:,}, individual or trust {person:,}; {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    ensure_pyogrio()
    for st in sys.argv[1:] or ["WI", "MT"]:
        load_state(st.upper())
