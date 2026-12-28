"""Data for the traffic plan (counts, business names and public estimates only; the log is public):
1. Sitemap pages per launched state (company pages search engines are told about).
2. Top 100 review: entries in each state's list whose name is also a large business in 3+ other states
   (likely a division of a national company), mirroring web/lib/top100.ts filters.
3. Per-state figures for press pitches: companies, combined estimated revenue, top industries by NAICS sector.
Run via db-probe (script: traffic_data)."""
import collections
import json
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
from public_companies import key as public_key  # noqa: E402

LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
EXCLUDE = re.compile(r"\b(NATION|TRIBE|TRIBAL|CASINO|GAMING|COOPERATIVE|CO-OP|MUTUAL|AUTHORITY|BANCORP|BANCORPORATION|BANCSHARES|"
                     r"HOLDINGS?|INTERESTS|FAMILY LIMITED PARTNERSHIP|PROPERTIES|BRANCH|TEAMSTERS|BROTHERHOOD|UNION|B\.V\.|GMBH|S\.A\.|"
                     r"NORTH AMERICA|US COMPANY|BOYS'? HOME)\b|\(U\.?S\.?A?\.?\)", re.I)
SPECIFIC = ("website_offering", "website_profile", "founded", "fmcsa", "sba_loans", "contracts")


def k2(n):
    w = [x for x in re.sub(r"[^A-Z ]", " ", n.upper()).split() if len(x) > 1 and x not in ("THE", "INC", "LLC", "CO", "CORP", "USA", "COMPANY")]
    return " ".join(w[:2])


with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '20min'")
    cur.execute("""select b.state, count(*) from businesses b where b.state = any(%s) and not b.is_individual
                   and coalesce(b.est_method, '') <> 'branch'
                   and not (coalesce(b.est_method, '') = 'industry_average' and coalesce(b.owner_name, '') = ''
                     and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = any(%s)))
                   group by 1 order by 2 desc""", (LAUNCHED, list(SPECIFIC)))
    pages = cur.fetchall()
    print(f"1. Sitemap company pages: {sum(n for _, n in pages):,} total")
    print("   " + ", ".join(f"{s} {n:,}" for s, n in pages), flush=True)

    cur.execute("select key from public_companies")
    listed = {r[0] for r in cur.fetchall()}
    cur.execute("select id from top100_hidden")
    hidden = {r[0] for r in cur.fetchall()}
    # Large businesses (over $50M estimated revenue) by name key, to spot one company listed in many states.
    cur.execute("select name, state from businesses where est_revenue_mid > 5e7 and state = any(%s)", (LAUNCHED,))
    states_of = collections.defaultdict(set)
    for name, st in cur.fetchall():
        states_of[k2(name)].add(st)
    cur.execute("select key from etl_state where key like 'top100_published%%' and value #>> '{}' = 'true'")
    published = {r[0] for r in cur.fetchall()}
    print(f"\n2. Top 100 review (published already: {sorted(published)})", flush=True)
    flagged_ids = {}
    for st in LAUNCHED:
        cur.execute("""
            select b.id, b.name, b.city, b.est_revenue_mid from businesses b
            where b.state = %s and b.est_value_mid > 0 and not b.is_nonprofit and not b.is_individual
              and coalesce(b.est_method, '') in ('employees', 'retirement_plan', 'fleet', 'verified')
              and not (coalesce(b.naics, '') ~ '^(551|92|813|5221|622|5241)')
              and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ('sec', 'irs990'))
            order by b.est_value_mid desc limit 500""", (st,))
        out, seen = [], set()
        for bid, name, city, rev in cur.fetchall():
            if bid in hidden or EXCLUDE.search(name):
                continue
            pk = public_key(name)
            if pk and pk in listed:
                continue
            k = k2(name)
            if k in seen:
                continue
            seen.add(k)
            out.append((bid, name, city, rev, len(states_of[k] - {st})))
            if len(out) == 100:
                break
        flags = [r for r in out if r[4] >= 3]
        flagged_ids[st] = [r[0] for r in flags]
        print(f"{st}: {len(out)} listed, {len(flags)} flagged: " + "; ".join(f"{n} ({c}, also {o} states)" for _, n, c, _, o in flags), flush=True)
        if st in ("CA", "TX", "FL", "NY", "OH"):
            top = [r for r in out if r[4] < 3][:5]
            print(f"   {st} top unflagged: " + "; ".join(f"{n} ({c}) ${float(rev) / 1e6:,.0f}M" for _, n, c, rev, _ in top), flush=True)
    print("FLAGGED_IDS " + json.dumps(flagged_ids))

    print("\n3. Pitch figures", flush=True)
    cur.execute("""select state, count(*), sum(est_revenue_mid), sum(est_value_mid) from businesses
                   where state = any(%s) and not is_individual and coalesce(est_method, '') <> 'branch' group by 1 order by 2 desc""", (LAUNCHED,))
    for st, n, rev, val in cur.fetchall():
        print(f"{st}: {n:,} companies, est. revenue ${float(rev or 0) / 1e9:,.0f}B, est. value ${float(val or 0) / 1e9:,.0f}B", flush=True)
