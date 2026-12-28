"""State business registrations: when each company was formed, and the officers named on its filing.

    DATABASE_URL=... python etl/state_filings.py --state NY

Free, from the states' own open-data portals (Socrata), for the states that publish them in bulk:
  NY  data.ny.gov n9v6-gdp6       Active Corporations: initial filing date, chief executive, registered agent
  PA  data.pa.gov xvd7-5r2c       Registered Businesses: creation date, officers by role
  CO  data.colorado.gov 4ykn-tg5h Business Entities: formation date, registered agent
  OR  data.oregon.gov tckn-sxa6   Active Businesses: registry date, authorized representative, registered agent
  CT  data.ct.gov n7gp-d28j + ka36-64k6  Business Master and Principals: registration date, officers and directors
  TX  data.texas.gov 9cir-efmm + jrea-zgmq  Comptroller franchise and sales-tax files: charter and first-sale dates
  FL  sftp.floridados.gov quarterly corporate file: filing date, up to six officers, registered agent
  IA  idh-be.iowa.gov dataset 554     Active Iowa Business Entities: effective date, registered agent
Other states: nothing to do (the step exits). Saved per business as source 'state_filing':
{"formed": year, "people": [{"name", "role", "officer"}], "filing": id, "registry": "..."}. The formation year is
evidence for etl/founded.py; officers feed the likely-to-sell score (enrich.sell_signals). A registered agent, an
organizer or an incorporator files for the company (often a lawyer or a filing service): kept with that role, never
counted as running it. Logs print counts only.
"""
import argparse
import json
import re
import time
import urllib.error
import urllib.parse
from collections import defaultdict

import psycopg

import enrich
from load import database_url
from matching import match_entities, name_tokens
from netutil import urlopen

PAGE = 50_000
NOT_OFFICER = {"registered agent", "organizer", "incorporator", "agent", "process agent"}
COMPANY_WORDS = re.compile(r"\b(LLC|L\.L\.C|INC|CORP|CORPORATION|COMPANY|CO\.|SERVICES?|AGENTS?|LTD|LLP|LP|PC|PLLC|TRUST|"
                           r"BANK|GROUP|HOLDINGS|PARTNERS|ASSOCIATES|SYSTEM|INCORPORATED|REGISTERED|FILINGS?)\b", re.I)


def fetch(domain, dataset, select, where=None):
    """Every row of a Socrata dataset, in pages, with retries for rate limits and dropped connections."""
    url, offset = f"https://{domain}/resource/{dataset}.json?", 0
    while True:
        q = {"$select": select, "$limit": PAGE, "$offset": offset, "$order": ":id"}
        if where:
            q["$where"] = where
        for attempt in range(1, 7):
            try:
                with urlopen(url + urllib.parse.urlencode(q), timeout=600) as r:
                    batch = json.loads(r.read())
                break
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                if attempt == 6:
                    raise
                print(f"state_filings: {dataset} offset {offset}: {type(e).__name__}, retrying", flush=True)
                time.sleep(30 * attempt)
        yield from batch
        if len(batch) < PAGE:
            return
        offset += PAGE
        if offset % 500_000 == 0:
            print(f"state_filings: {dataset} {offset:,} rows read", flush=True)


def year(v):
    m = re.match(r"(\d{4})", str(v or ""))
    y = int(m.group(1)) if m else None
    return y if y and 1800 <= y <= time.gmtime().tm_year else None


def person(*parts):
    """A person's name from its parts, or None for a company or a blank."""
    name = " ".join(p.strip() for p in parts if p and p.strip())
    name = re.sub(r"\s+", " ", name).strip(" ,.")
    if not name or COMPANY_WORDS.search(name) or any(c.isdigit() for c in name):
        return None
    words = name.split()
    return name.title() if 2 <= len(words) <= 5 else None


def add_person(e, name, role):
    if not name:
        return
    role = (role or "Principal").strip().title()
    if any(p["name"] == name and p["role"] == role for p in e["people"]):
        return
    e["people"].append({"name": name, "role": role, "officer": role.lower() not in NOT_OFFICER})


# Every word of every listed business's name in the state (set by main). The states list millions of shell, dissolved
# and unrelated names; a filing is read only if all its name's words appear here, so it could match.
WORDS = set()


def plausible(name):
    toks = name_tokens(name)
    return bool(toks) and toks <= WORDS


def new_entity(filing, name, registry):
    return {"names": {name}, "places": set(), "formed": None, "people": [], "filing": filing, "registry": registry}


def ny():
    out = {}
    sel = ("dos_id, current_entity_name, initial_dos_filing_date, chairman_name, registered_agent_name, "
           "location_city, location_zip, dos_process_city, dos_process_zip, chairman_address_1, location_address_1")
    for r in fetch("data.ny.gov", "n9v6-gdp6", sel):
        name = (r.get("current_entity_name") or "").strip()
        if not plausible(name):
            continue
        e = out[r["dos_id"]] = new_entity(r["dos_id"], name, "New York Department of State")
        e["formed"] = year(r.get("initial_dos_filing_date"))
        for city, zip_, addr in ((r.get("location_city"), r.get("location_zip"), r.get("location_address_1")),
                                 (r.get("dos_process_city"), r.get("dos_process_zip"), None)):
            if city or zip_:
                e["places"].add(((addr or "").strip(), (city or "").strip().upper(), str(zip_ or "")[:5]))
        add_person(e, person(r.get("chairman_name")), "Chief Executive")
        add_person(e, person(r.get("registered_agent_name")), "Registered Agent")
    return out


def pa():
    out = {}
    sel = "filing_number, business_name, creationdate, party_type, first_name, middle_name, last_name, address_line1, city, zip"
    for r in fetch("data.pa.gov", "xvd7-5r2c", sel):
        fid, name = r.get("filing_number"), (r.get("business_name") or "").strip()
        if not fid or not plausible(name):
            continue
        e = out.get(fid) or out.setdefault(fid, new_entity(fid, name, "Pennsylvania Department of State"))
        e["names"].add(name)
        e["formed"] = e["formed"] or year(r.get("creationdate"))
        if r.get("city") or r.get("zip"):
            e["places"].add(((r.get("address_line1") or "").strip(), (r.get("city") or "").strip().upper(), str(r.get("zip") or "")[:5]))
        if r.get("party_type"):
            add_person(e, person(r.get("first_name"), r.get("middle_name"), r.get("last_name")), r["party_type"])
    return out


def co():
    out = {}
    sel = ("entityid, entityname, entityformdate, entitystatus, principalcity, principalzipcode, principaladdress1, "
           "agentfirstname, agentmiddlename, agentlastname")
    for r in fetch("data.colorado.gov", "4ykn-tg5h", sel):
        name = (r.get("entityname") or "").strip()
        if not plausible(name) or (r.get("entitystatus") or "").lower() not in ("good standing", "exists", "active", ""):
            continue
        e = out[r["entityid"]] = new_entity(r["entityid"], name, "Colorado Secretary of State")
        e["formed"] = year(r.get("entityformdate"))
        e["places"].add(((r.get("principaladdress1") or "").strip(), (r.get("principalcity") or "").strip().upper(),
                         str(r.get("principalzipcode") or "")[:5]))
        add_person(e, person(r.get("agentfirstname"), r.get("agentmiddlename"), r.get("agentlastname")), "Registered Agent")
    return out


def or_():
    out = {}
    sel = ("registry_number, business_name, registry_date, associated_name_type, first_name, middle_name, last_name, "
           "address, city, zip")
    for r in fetch("data.oregon.gov", "tckn-sxa6", sel):
        fid, name = r.get("registry_number"), (r.get("business_name") or "").strip()
        if not fid or not plausible(name):
            continue
        e = out.get(fid) or out.setdefault(fid, new_entity(fid, name, "Oregon Secretary of State"))
        e["formed"] = e["formed"] or year(r.get("registry_date"))
        kind = (r.get("associated_name_type") or "").upper()
        if kind in ("PRINCIPAL PLACE OF BUSINESS", "MAILING ADDRESS"):
            e["places"].add(((r.get("address") or "").strip(), (r.get("city") or "").strip().upper(), str(r.get("zip") or "")[:5]))
        elif kind in ("REGISTERED AGENT", "AUTHORIZED REPRESENTATIVE"):
            add_person(e, person(r.get("first_name"), r.get("middle_name"), r.get("last_name")), kind)
    return out


def ct():
    out = {}
    sel = "id, name, status, date_registration, billingstreet, billingcity, billingpostalcode"
    for r in fetch("data.ct.gov", "n7gp-d28j", sel, where="status='Active'"):
        name = (r.get("name") or "").strip()
        if not plausible(name):
            continue
        e = out[r["id"]] = new_entity(r["id"], name, "Connecticut Secretary of the State")
        e["formed"] = year(r.get("date_registration"))
        e["places"].add(((r.get("billingstreet") or "").strip(), (r.get("billingcity") or "").strip().upper(),
                         str(r.get("billingpostalcode") or "")[:5]))
    for r in fetch("data.ct.gov", "ka36-64k6", "business_id, firstname, middlename, lastname, name__c, designation"):
        e = out.get(r.get("business_id"))
        if e:
            role = (r.get("designation") or "Principal").split(";")[0]
            add_person(e, person(r.get("firstname"), r.get("middlename"), r.get("lastname")) or person(r.get("name__c")), role)
    return out


def tx():
    """Texas publishes no officers in bulk, but the Comptroller's files date each company: its Secretary of State
    charter (franchise taxpayers) and the first sale at each sales-tax location."""
    out = {}
    sel = ("taxpayer_number, taxpayer_name, taxpayer_address, taxpayer_city, taxpayer_zip, sos_charter_date, "
           "responsibility_beginning_date")
    for r in fetch("data.texas.gov", "9cir-efmm", sel):
        fid, name = r.get("taxpayer_number"), (r.get("taxpayer_name") or "").strip()
        if not fid or not plausible(name):
            continue
        e = out[fid] = new_entity(fid, name, "Texas Comptroller of Public Accounts")
        e["formed"] = year(r.get("sos_charter_date")) or year(r.get("responsibility_beginning_date"))
        e["places"].add(((r.get("taxpayer_address") or "").strip(), (r.get("taxpayer_city") or "").strip().upper(),
                         str(r.get("taxpayer_zip") or "")[:5]))
    sel = ("taxpayer_number, taxpayer_name, outlet_name, outlet_address, outlet_city, outlet_zip_code, outlet_first_sales_date, "
           "outlet_permit_issue_date")
    for r in fetch("data.texas.gov", "jrea-zgmq", sel):
        fid = r.get("taxpayer_number")
        names = [n.strip() for n in (r.get("taxpayer_name"), r.get("outlet_name")) if n and plausible(n.strip())]
        if not fid or not names:
            continue
        e = out.get(fid) or out.setdefault(fid, new_entity(fid, names[0], "Texas Comptroller of Public Accounts"))
        e["names"].update(names)
        e["places"].add(((r.get("outlet_address") or "").strip(), (r.get("outlet_city") or "").strip().upper(),
                         str(r.get("outlet_zip_code") or "")[:5]))
        first = year(r.get("outlet_first_sales_date")) or year(r.get("outlet_permit_issue_date"))
        if first and (not e["formed"] or first < e["formed"]):
            e["formed"] = first
    return out


FL_TITLES = {"P": "President", "T": "Treasurer", "C": "Chairman", "V": "Vice President", "S": "Secretary", "D": "Director",
             "MGR": "Manager", "MGRM": "Managing Member", "AMBR": "Authorized Member", "MBR": "Member", "AP": "Authorized Person",
             "CEO": "Chief Executive", "PRES": "President", "OWNE": "Owner", "GP": "General Partner"}


def fl_date(v):
    v = (v or "").strip()
    if len(v) != 8 or not v.isdigit():
        return None
    return year(v[:4]) if 1800 <= int(v[:4]) <= 2100 else year(v[4:])


def fl():
    """Florida Division of Corporations quarterly corporate file (fixed width, 1440 characters a record; layout on
    dos.fl.gov "Corporate File Definitions"), by SFTP with the public login Florida publishes for these downloads."""
    import io
    import os
    import subprocess
    import tempfile
    import paramiko
    tr = paramiko.Transport(("sftp.floridados.gov", 22))
    tr.connect(username="Public", password="PubAccess1845!")
    sf = paramiko.SFTPClient.from_transport(tr)
    folder = "/Public/doc/Quarterly/Cor"
    files = sorted(a.filename for a in sf.listdir_attr(folder) if "event" not in a.filename.lower())   # events: not needed
    print(f"state_filings: FL quarterly files {files}", flush=True)
    out, raw_people = {}, []

    def lines():
        for f in files:
            path = f"{folder}/{f}"
            if f.lower().endswith(".zip"):
                # Florida's server refuses many parallel reads ("insufficient resources"): a few at a time. The zip
                # uses Deflate64, which Python's zipfile can't read; Info-ZIP's unzip can.
                with tempfile.NamedTemporaryFile(suffix=".zip") as tmp:
                    sf.get(path, tmp.name, prefetch=True, max_concurrent_prefetch_requests=8)
                    print(f"state_filings: FL {f} downloaded ({os.path.getsize(tmp.name) / 1e6:,.0f} MB)", flush=True)
                    proc = subprocess.Popen(["unzip", "-p", tmp.name], stdout=subprocess.PIPE)
                    yield from io.TextIOWrapper(proc.stdout, encoding="latin-1", newline="")
                    proc.wait()
            elif f.lower().endswith(".txt"):
                with sf.open(path, "rb") as fh:
                    fh.prefetch(max_concurrent_requests=8)
                    yield from io.TextIOWrapper(fh, encoding="latin-1", newline="")

    f_ = lambda line, start, length: line[start - 1:start - 1 + length].strip()  # noqa: E731
    for line in lines():
        if len(line) < 1000 or f_(line, 205, 1) != "A" or f_(line, 206, 15) not in ("DOMP", "FORP", "FLAL", "FORL", "DOMLP", "FORLP"):
            continue
        name = f_(line, 13, 192)
        if not plausible(name):
            continue
        fid = f_(line, 1, 12)
        e = out[fid] = new_entity(fid, name, "Florida Division of Corporations")
        e["formed"] = fl_date(f_(line, 473, 8))
        e["places"].add((f_(line, 221, 42), f_(line, 305, 28).upper(), f_(line, 335, 10)[:5]))
        if f_(line, 587, 1) == "P":
            raw_people.append((e, f_(line, 545, 42), "Registered Agent"))
        for i in range(6):
            base = 669 + 128 * i
            if f_(line, base + 4, 1) == "P" and f_(line, base + 5, 42):
                code = f_(line, base, 4).upper()
                raw_people.append((e, f_(line, base + 5, 42), FL_TITLES.get(code, code.title() or "Officer")))
    tr.close()
    # Which order are the names in? Count, on businesses named after a family, whether the business's word is the
    # name's first or its last word, and read every name in the order that matches more often.
    first = last = 0
    for e, n, _ in raw_people[:300_000]:
        words, biz = n.upper().replace(",", " ").split(), set(next(iter(e["names"])).upper().split())
        if len(words) >= 2:
            first += words[0] in biz and len(words[0]) > 3
            last += words[-1] in biz and len(words[-1]) > 3
    surname_first = first > last
    print(f"state_filings: FL names {'surname first' if surname_first else 'given name first'} ({first:,} vs {last:,})", flush=True)
    for e, n, role in raw_people:
        words = n.replace(",", " ").split()
        if surname_first and len(words) >= 2:
            words = words[1:] + words[:1]
        add_person(e, person(" ".join(words)), role)
    return out


def ia():
    """Iowa Data Hub "Active Iowa Business Entities" (dataset 554, CC BY): effective date and registered agent. Column
    names are read from the file's header (printed), matched by meaning."""
    import csv
    import io
    import subprocess
    import tempfile
    # The "rows.csv" link serves a zip holding the CSV.
    with tempfile.NamedTemporaryFile(suffix=".dat") as tmp:
        with urlopen("https://idh-be.iowa.gov/api/v1/datasets/554/rows.csv", timeout=1800) as r:
            while chunk := r.read(1 << 20):
                tmp.write(chunk)
        tmp.flush()
        with open(tmp.name, "rb") as fh:
            is_zip = fh.read(2) == b"PK"
        if is_zip:
            text = subprocess.run(["unzip", "-p", tmp.name], check=True, capture_output=True).stdout.decode("utf-8", "replace")
        else:
            with open(tmp.name, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
    if True:
        rows = csv.DictReader(io.StringIO(text))
        cols = rows.fieldnames or []
        print(f"state_filings: IA columns {cols}", flush=True)
        pick = lambda *keys, avoid=(): next((c for c in cols if all(k in c.lower() for k in keys)  # noqa: E731
                                              and not any(a in c.lower() for a in avoid)), None)
        c_id, c_name = pick("corp", "number") or pick("number"), pick("legal", "name") or pick("name", avoid=("agent", "type"))
        c_date = pick("effective") or pick("date")
        c_city = pick("home", "city") or pick("principal", "city") or pick("city", avoid=("agent", "ra_"))
        c_zip = pick("home", "zip") or pick("principal", "zip") or pick("zip", avoid=("agent", "ra_"))
        c_agent = pick("registered_agent") or pick("agent", "name") or pick("ra", "name") or next((c for c in cols if c.lower().startswith("ra_") and "name" in c.lower()), None)
        print(f"state_filings: IA using id={c_id} name={c_name} date={c_date} city={c_city} zip={c_zip} agent={c_agent}", flush=True)
        out = {}
        for r_ in rows:
            name = (r_.get(c_name) or "").strip()
            if not c_id or not plausible(name):
                continue
            fid = r_.get(c_id) or name
            e = out.get(fid) or out.setdefault(fid, new_entity(fid, name, "Iowa Secretary of State"))
            e["formed"] = e["formed"] or year(r_.get(c_date)) or (fl_date(r_.get(c_date)) if c_date else None)
            e["places"].add(("", (r_.get(c_city) or "").strip().upper(), str(r_.get(c_zip) or "")[:5]))
            add_person(e, person(r_.get(c_agent)), "Registered Agent")
    return out


READERS = {"NY": ny, "PA": pa, "CO": co, "OR": or_, "CT": ct, "TX": tx, "FL": fl, "IA": ia}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    state = ap.parse_args().state.upper()
    if state not in READERS:
        print(f"state_filings: no free bulk registration file for {state}; skipped", flush=True)
        return
    t = time.time()
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        biz = enrich.businesses(cur, state)
    for b in biz:
        WORDS.update(name_tokens(b["name"]))
    entities = READERS[state]()
    print(f"state_filings: {len(entities):,} {state} filings could match ({time.time() - t:,.0f}s)", flush=True)
    matches = match_entities(entities, biz)
    out = {}
    for fid, key in matches.items():
        e = entities[fid]
        d = {"formed": e["formed"], "people": e["people"][:8], "filing": e["filing"], "registry": e["registry"]}
        # Two filings for one business (an old corporation and a newer LLC): keep the older one.
        if key not in out or (d["formed"] or 9999) < (out[key]["formed"] or 9999):
            out[key] = d
    officers = sum(1 for d in out.values() if any(p["officer"] for p in d["people"]))
    print(f"state_filings: matched {len(out):,} of {len(biz):,} businesses; {sum(1 for d in out.values() if d['formed']):,} "
          f"with a formation year, {officers:,} with an officer named", flush=True)
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        enrich.save(cur, state, "state_filing", out)


if __name__ == "__main__":
    main()
