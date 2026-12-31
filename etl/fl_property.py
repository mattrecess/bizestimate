"""Florida property: the commercial or industrial building each Florida business sits in, from the Florida Department
of Revenue's statewide tax roll (NAL files, public, one zip per county, refreshed yearly).

A business matches a parcel on street address + ZIP. Only commercial (DOR use 010-039) and industrial (040-049)
parcels are kept: homes are left out, so nobody's house and what it's worth appear on a company page. The owner's
name is stored only when it is a company; individuals and trusts are recorded as a type, never by name.
owner_is_business marks a building whose owner name matches the business (it appears to own its building).

Table business_property, keyed by biz_key (survives reloads). Prints counts only."""
import csv
import io
import json
import re
import time
import urllib.parse
import urllib.error
import urllib.request
import zipfile
from collections import defaultdict

import psycopg

from load import database_url

UA = {"User-Agent": "SeeBITDA open-data loader", "Accept": "application/json;odata=verbose"}
SITE = "https://floridarevenue.com"
ROLL = "2026F"
FOLDER = f"/property/dataportal/Documents/PTO Data Portal/Tax Roll Data Files/NAL/{ROLL}"
csv.field_size_limit(10**8)

SCHEMA = """
create table if not exists business_property (
  biz_key text primary key,
  state text not null,
  parcel_id text not null,
  county_no int,
  use_code text,                 -- DOR use code (010-049 kept)
  use_label text,                -- 'commercial' | 'industrial'
  just_value numeric,            -- assessor's just (market) value, whole parcel
  land_value numeric,
  land_sqft numeric,
  building_sqft numeric,         -- total living/usable area on the roll
  year_built int,
  buildings int,
  owner_type text,               -- 'business' (the company itself) | 'company' | 'trust' | 'individual' | 'government'
  owner_company text,            -- the owner's name only when it is a company (never a person or a trust)
  owner_is_business boolean not null default false,
  businesses_at_address int,     -- other businesses listed at the same address (multi-tenant buildings)
  roll text,
  updated_at timestamptz not null default now())"""

SUFFIX = {"STREET": "ST", "AVENUE": "AVE", "ROAD": "RD", "DRIVE": "DR", "BOULEVARD": "BLVD", "LANE": "LN", "COURT": "CT",
          "PLACE": "PL", "PARKWAY": "PKWY", "HIGHWAY": "HWY", "CIRCLE": "CIR", "TERRACE": "TER", "TRAIL": "TRL",
          "NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W", "NORTHEAST": "NE", "NORTHWEST": "NW", "SOUTHEAST": "SE",
          "SOUTHWEST": "SW", "SUITE": "STE"}


def addr_key(a, z):
    if not a or not z:
        return None
    a = a.upper().split(",")[0]
    a = re.split(r"\s(?:STE|SUITE|UNIT|APT|BLDG|#)\s*\S*", " " + a)[0]
    a = re.sub(r"[^A-Z0-9 ]", " ", a)
    w = [SUFFIX.get(t, t) for t in a.split()]
    if not w or not w[0][0].isdigit():
        return None
    return " ".join(w) + "|" + str(z)[:5]


STOP = {"LLC", "INC", "CORP", "CORPORATION", "CO", "COMPANY", "THE", "LTD", "LP", "LLP", "PA", "PLLC", "OF", "AND", "GROUP",
        "HOLDINGS", "PROPERTIES", "PROPERTY", "INVESTMENTS", "ENTERPRISES", "REALTY", "TRUST", "TRUSTEE", "TR"}


def toks(n):
    return {t for t in re.sub(r"[^A-Z0-9 ]", " ", (n or "").upper()).split() if t not in STOP and len(t) > 1}


def name_match(biz, owner):
    a, b = toks(biz), toks(owner)
    return bool(a and b) and len(a & b) / min(len(a), len(b)) >= 0.6


COMPANY = re.compile(r"\b(LLC|L L C|INC|CORP|CORPORATION|LTD|LP|LLLP|LLP|CO|COMPANY|PARTNERSHIP|ASSOCIATES|PROPERTIES|HOLDINGS|"
                     r"INVESTMENTS|ENTERPRISES|REALTY|PLLC|PA|BANK|CHURCH|ASSOCIATION|ASSN|FOUNDATION|PARTNERS)\b")
TRUST = re.compile(r"\b(TRUST|TRUSTEE|TRUSTEES|TR|TRS|REVOCABLE|LIVING|ESTATE)\b")
GOV = re.compile(r"\b(COUNTY|CITY OF|STATE OF|SCHOOL BOARD|AUTHORITY|DISTRICT|UNITED STATES|FLORIDA DEPT|BOARD OF)\b")


def owner_type(owner):
    o = (owner or "").upper()
    if GOV.search(o):
        return "government"
    if TRUST.search(o):
        return "trust"
    if COMPANY.search(o):
        return "company"
    return "individual"


def num(v):
    try:
        f = float(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None
    return None if f is None or f != f else f   # NaN (blank numbers in geodatabases) -> None


PAUSE = 20   # seconds between county files: the portal answers 429 to quick successive downloads (Dec 31)


def fetch(u, timeout=900):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 4:
                raise
            wait = int(e.headers.get("Retry-After") or 0) or 120 * (attempt + 1)
            print(f"  rate limited; waiting {wait} s", flush=True)
            time.sleep(wait)


def main():
    t0 = time.time()
    api = f"{SITE}/property/dataportal/_api/web/GetFolderByServerRelativeUrl('{urllib.parse.quote(FOLDER)}')/Files"
    files = sorted(json.loads(fetch(api, 120))["d"]["results"], key=lambda f: f["Name"])
    print(f"fl_property: {len(files)} county files in {ROLL}", flush=True)
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("set statement_timeout = '20min'")
        cur.execute(SCHEMA)
        cur.execute("""select biz_key, name, address, zip from businesses
                       where state = 'FL' and not is_individual and coalesce(est_method, '') <> 'branch' and coalesce(address, '') <> ''""")
        by_key = defaultdict(list)
        for bk, n, a, z in cur.fetchall():
            k = addr_key(a, z)
            if k:
                by_key[k].append((bk, n))
        conn.commit()
        print(f"fl_property: {sum(len(v) for v in by_key.values()):,} Florida businesses at {len(by_key):,} addresses", flush=True)
        # Counties already loaded this roll are skipped, so a run cut short picks up where it stopped.
        cur.execute("select distinct county_no from business_property where state = 'FL' and roll = %s", (ROLL,))
        have = {r[0] for r in cur.fetchall()}
        out, done = {}, set()
        for f in files:
            m = re.search(r" (\d+) ", f["Name"])
            co = int(m.group(1)) if m else None
            if co in have:
                continue
            if done:
                time.sleep(PAUSE)
            try:
                z = zipfile.ZipFile(io.BytesIO(fetch(SITE + urllib.parse.quote(f["ServerRelativeUrl"]))))
            except Exception as e:
                print(f"  {f['Name']}: download failed ({str(e)[:60]})", flush=True)
                continue
            parcels = defaultdict(list)
            for r in csv.DictReader(io.TextIOWrapper(z.open(z.namelist()[0]), encoding="latin-1")):
                uc = (r.get("DOR_UC") or "").strip().zfill(3)
                if not ("010" <= uc <= "049"):
                    continue
                k = addr_key(r.get("PHY_ADDR1"), r.get("PHY_ZIPCD"))
                if k and k in by_key:
                    parcels[k].append(r)
            n0 = len(out)
            for k, ps in parcels.items():
                for bk, name in by_key[k]:
                    own = next((p for p in ps if name_match(name, p.get("OWN_NAME"))), None)
                    p = own or max(ps, key=lambda p: num(p.get("JV")) or 0)
                    uc = (p.get("DOR_UC") or "").strip().zfill(3)
                    ot = "business" if own else owner_type(p.get("OWN_NAME"))
                    yb = int(num(p.get("ACT_YR_BLT")) or 0) or None
                    out[bk] = (bk, "FL", p.get("PARCEL_ID"), int(num(p.get("CO_NO")) or 0) or None, uc,
                               "commercial" if uc < "040" else "industrial", num(p.get("JV")), num(p.get("LND_VAL")),
                               num(p.get("LND_SQFOOT")), num(p.get("TOT_LVG_AREA")), yb if yb and 1800 < yb <= 2027 else None,
                               int(num(p.get("NO_BULDNG")) or 0) or None, ot,
                               (p.get("OWN_NAME") or "").strip()[:200] if ot in ("business", "company", "government") else None,
                               bool(own), len(by_key[k]) - 1, ROLL)
            done.add(co)
            print(f"  {f['Name']}: {len(out) - n0:,} businesses matched", flush=True)
        cur.execute("create temp table bp_new (like business_property including defaults) on commit drop")
        with cur.copy("""copy bp_new (biz_key, state, parcel_id, county_no, use_code, use_label, just_value, land_value, land_sqft,
                         building_sqft, year_built, buildings, owner_type, owner_company, owner_is_business,
                         businesses_at_address, roll) from stdin""") as cp:
            for row in out.values():
                cp.write_row(row)
        # Replace only the counties read in this run; the others keep their rows.
        cur.execute("delete from business_property where state = 'FL' and (county_no = any(%s) or roll <> %s)", (list(done), ROLL))
        cur.execute("""insert into business_property select * from bp_new on conflict (biz_key) do update set
                         parcel_id = excluded.parcel_id, county_no = excluded.county_no, use_code = excluded.use_code,
                         use_label = excluded.use_label, just_value = excluded.just_value, land_value = excluded.land_value,
                         land_sqft = excluded.land_sqft, building_sqft = excluded.building_sqft, year_built = excluded.year_built,
                         buildings = excluded.buildings, owner_type = excluded.owner_type, owner_company = excluded.owner_company,
                         owner_is_business = excluded.owner_is_business, businesses_at_address = excluded.businesses_at_address,
                         roll = excluded.roll, updated_at = now()""")
        cur.execute("select count(distinct county_no) from business_property where state = 'FL'")
        print(f"fl_property: counties loaded so far {cur.fetchone()[0]} of {len(files)} ({len(done)} this run)", flush=True)
        cur.execute("""select count(*), count(*) filter (where owner_is_business), count(*) filter (where use_label = 'industrial'),
                       count(*) filter (where owner_type = 'company'), count(*) filter (where owner_type in ('individual', 'trust'))
                       from business_property where state = 'FL'""")
        n, own, ind, comp, person = cur.fetchone()
        cur.execute("""select count(*) from business_property p join businesses b on b.biz_key = p.biz_key where b.indexable""")
        ix = cur.fetchone()[0]
        conn.commit()
    print(f"fl_property: {n:,} businesses matched to a commercial/industrial building ({ix:,} on indexable pages); "
          f"{own:,} appear to own it; {ind:,} industrial; owner another company {comp:,}, individual or trust {person:,}; "
          f"{time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    main()
