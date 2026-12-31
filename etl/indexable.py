"""Mark which company pages search engines should see (businesses.indexable), for the sitemaps.

The test matches web/lib/thin.ts (keep them in step): a launched state's company (not a person, not a branch
location) that has a named owner, or isn't an industry-average guess without a company-specific record and has a
website, phone, $5M+ estimated revenue or a public record. Company pages still decide noindex for themselves; this
only keeps the sitemaps fast. Runs after the public-record steps; --state ALL does every state."""
import argparse
import json
import os
import time

import psycopg

from load import ROOT, database_url

SPECIFIC = ["website_offering", "website_profile", "founded", "fmcsa", "sba_loans", "contracts"]
RECORD = SPECIFIC + ["form5500_people", "sba", "irs990", "benefits_insurance", "fdic", "ncua", "sec", "state_filing"]
BIG = 5_000_000
BATCH = 20_000   # ids per update
PAUSE = 0.5      # seconds between updates

# Duplicate listings of one company (etl/twins.py, page_twins.twin_of) stay out: they point at their twin.
RULE = """(not b.is_individual and coalesce(b.est_method, '') <> 'branch'
  and not exists (select 1 from page_twins t where t.id = b.id and t.twin_of is not null) and (
  coalesce(b.owner_name, '') <> '' or (
    not (coalesce(b.est_method, '') = 'industry_average'
         and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = any(%(specific)s)))
    and (coalesce(b.website, '') <> '' or coalesce(b.phone, '') <> '' or coalesce(b.site_phone, '') <> ''
         or coalesce(b.est_revenue_mid, 0) >= %(big)s
         or exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = any(%(record)s))))))"""


def mark(cur, state, launched):
    t = time.time()
    if state not in launched:
        cur.execute("update businesses set indexable = false where state = %s and indexable", (state,))
        print(f"indexable: {state} not launched; cleared {cur.rowcount:,}", flush=True)
        return
    # In batches of BATCH ids with a pause between, so the site keeps its share of the database: one statement
    # per state rewrote up to 600,000 rows at once and slowed every page (Dec 29).
    cur.execute("select min(id), max(id) from businesses where state = %s", (state,))
    lo, hi = cur.fetchone()
    changed = 0
    start = lo or 0
    while lo is not None and start <= hi:
        cur.execute(f"""update businesses b set indexable = r.v from (
                          select b.id, {RULE} as v from businesses b
                          where b.state = %(st)s and b.id >= %(a)s and b.id < %(z)s) r
                        where b.id = r.id and b.indexable is distinct from r.v""",
                    dict(st=state, a=start, z=start + BATCH, specific=SPECIFIC, record=RECORD, big=BIG))
        changed += cur.rowcount
        start += BATCH
        time.sleep(PAUSE)
    cur.execute("select count(*) filter (where indexable), count(*) from businesses where state = %s", (state,))
    yes, n = cur.fetchone()
    print(f"indexable: {state} {yes:,} of {n:,} pages ({changed:,} changed, {time.time() - t:.0f} s)", flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    ap.add_argument("--from", dest="start", default="", help="with --state ALL: resume at this state code")
    args = ap.parse_args()
    state = args.state.upper()
    launched = json.load(open(os.path.join(ROOT, "web", "lib", "launched-states.json")))
    with psycopg.connect(database_url(), autocommit=True) as conn, conn.cursor() as cur:
        cur.execute("set statement_timeout = '60min'")
        if state == "ALL":
            cur.execute("select distinct state from businesses where state is not null")
            for (st,) in sorted(cur.fetchall()):
                if st >= args.start.upper():
                    mark(cur, st, launched)
        else:
            mark(cur, state, launched)
