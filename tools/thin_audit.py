"""How much substance each sitemap company page has: counts by tier, per state and overall (counts only).
Facts beyond the PPP-loan estimate: owner, website, phone, and public records (401(k), DOT fleet, SBA, contracts,
nonprofit filings, founded year, benefits, website profile)."""
import collections
import json
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
REC = ("form5500_people", "fmcsa", "sba", "sba_loans", "contracts", "irs990", "founded", "benefits_insurance", "website_profile",
       "website_offering", "fdic", "ncua", "sec")
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '30min'")
    cur.execute("""
      with b as (
        select b.state, b.est_revenue_mid,
          (coalesce(b.owner_name, '') <> '')::int + (coalesce(b.website, '') <> '')::int
          + (coalesce(to_jsonb(b) ->> 'phone', '') <> '' or coalesce(to_jsonb(b) ->> 'site_phone', '') <> '')::int
          + (select count(distinct s.source) from business_sources s where s.biz_key = b.biz_key and s.source = any(%s))::int as facts
        from businesses b
        where b.state = any(%s) and not b.is_individual and coalesce(b.est_method, '') <> 'branch'
          and coalesce(b.est_method, '') <> 'industry_average')
      select state, case when facts = 0 then '0 facts' when facts = 1 then '1 fact' when facts = 2 then '2 facts' else '3+ facts' end,
             (est_revenue_mid >= 5e6) as big, count(*)
      from b group by 1, 2, 3""", (list(REC), LAUNCHED))
    tot = collections.Counter(); st = collections.defaultdict(collections.Counter)
    for s, tier, big, n in cur.fetchall():
        tot[tier] += n; tot["$5M+ revenue"] += n if big else 0; st[s][tier] += n
        if big: tot[f"{tier}, $5M+"] += n
    all_n = sum(v for k, v in tot.items() if k in ("0 facts", "1 fact", "2 facts", "3+ facts"))
    print(f"pages: {all_n:,}")
    for k in ("0 facts", "1 fact", "2 facts", "3+ facts", "$5M+ revenue", "0 facts, $5M+", "1 fact, $5M+"):
        print(f"  {k}: {tot[k]:,} ({tot[k] / all_n:.0%})")
    for s in ("OK", "TX", "CA", "NY", "WY"):
        n = sum(st[s].values())
        print(f"  {s}: " + ", ".join(f"{k} {st[s][k] / n:.0%}" for k in ("0 facts", "1 fact", "2 facts", "3+ facts")))
