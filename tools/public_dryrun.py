"""Dry run: businesses on the map whose name matches a US-listed company (public_companies) but which the SEC step
didn't mark. Counts, business names and public estimates only."""
import collections
import json
import os
import re
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
from public_companies import key  # noqa: E402

LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
SUFFIX = {"THE", "INC", "LLC", "CO", "CORP", "CORPORATION", "COMPANY", "INCORPORATED", "LTD", "PLC", "LP", "LLP", "USA", "US", "NA", "SA", "NV", "AG", "SE", "HOLDINGS", "HOLDING", "GROUP"}
norm = lambda n: " ".join(w for w in re.sub(r"[^A-Z0-9 ]", " ", (n or "").upper()).split() if w not in SUFFIX)  # noqa: E731
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '20min'")
    cur.execute("select key, name, ticker from public_companies")
    pub = cur.fetchall()
    keys = {}
    for k, n, t in pub:
        keys[k] = (n, t); keys[k.replace(" ", "")] = (n, t)
    full = {norm(n).replace(" ", ""): (n, t) for _, n, t in pub if norm(n)}
    cur.execute("""select b.id, b.name, b.city, b.state, b.est_revenue_mid from businesses b
                   where b.state = any(%s) and b.lat is not null and coalesce(b.est_method, '') <> 'branch' and not b.is_individual
                     and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = 'sec')""", (LAUNCHED,))
    by = collections.Counter(); kinds = collections.Counter(); small = []; big = []
    for bid, name, city, st, rev in cur:
        rev = float(rev or 0)
        f = norm(name).replace(" ", "")
        if f and f in full:
            kinds["full name"] += 1; by[st] += 1; big.append((name, city, st, rev, full[f][1])); continue
        k = key(name)
        if k and (k in keys or k.replace(" ", "") in keys):
            if rev >= 25e6:
                kinds["key, $25M+"] += 1; by[st] += 1; big.append((name, city, st, rev, keys.get(k, keys.get(k.replace(" ", "")))[1]))
            else:
                kinds["key, under $25M (not hidden)"] += 1; small.append((name, city, st, rev, keys.get(k, keys.get(k.replace(" ", "")))[1]))
    print("matches:", dict(kinds))
    print("would hide by state:", dict(by.most_common()))
    big.sort(key=lambda r: -r[3])
    print("largest would-hide:", "; ".join(f"{n} ({c}, {s}) ${r / 1e6:,.0f}M [{t}]" for n, c, s, r, t in big[:25]))
    import random; random.seed(1)
    print("sample full-name matches under $25M:", "; ".join(f"{n} ({c}, {s}) ${r / 1e6:,.1f}M [{t}]" for n, c, s, r, t in random.sample([b for b in big if b[3] < 25e6], min(15, len([b for b in big if b[3] < 25e6])))))
    print("sample small key matches (kept):", "; ".join(f"{n} ({c}, {s}) [{t}]" for n, c, s, r, t in random.sample(small, min(15, len(small)))))
