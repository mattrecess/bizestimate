"""Read-only: the pilot gates per state (docs/multistate.md): size added, estimate mix, accuracy against reported
revenue, and that a pilot state is still hidden. Counts and aggregates only (the log is public).
Run via the DB probe workflow (script: pilot_check)."""
import json
import math
import os
import statistics as st

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))


def summary(ratios):
    if not ratios:
        return "n=0"
    logs = [math.log(r) for r in ratios]
    within = sum(1 for r in ratios if 0.67 <= r <= 1.5) / len(ratios)
    return (f"n={len(ratios):5d}  median est/actual {math.exp(st.median(logs)):5.2f}  "
            f"typical miss {math.exp(st.median([abs(x) for x in logs])):4.2f}x  within 1.5x: {within:4.0%}")


with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select pg_database_size(current_database())")
    print(f"database: {cur.fetchone()[0] / 1e6:,.0f} MB   launched: {LAUNCHED}")
    cur.execute("select state, count(*) from businesses group by 1 order by 2 desc")
    states = cur.fetchall()
    print("businesses by state:", states)
    for state, n in states:
        print(f"\n== {state} ({'launched' if state in LAUNCHED else 'pilot, hidden'}): {n:,} businesses")
        # Bytes this state's rows take in the per-business tables (row data, not indexes).
        size = 0
        for table, key in [("businesses", "b.id"), ("ppp_loans", "x.business_id"), ("business_comps", "x.id"),
                           ("business_lenders", "x.business_id")]:
            if table == "businesses":
                cur.execute("select coalesce(sum(pg_column_size(b.*)), 0) from businesses b where b.state = %s", (state,))
            else:
                cur.execute(f"select coalesce(sum(pg_column_size(x.*)), 0) from {table} x join businesses b on b.id = {key} "
                            "where b.state = %s", (state,))
            size += cur.fetchone()[0]
        cur.execute("select coalesce(sum(pg_column_size(s.*)), 0) from business_sources s join businesses b on b.biz_key = s.biz_key "
                    "where b.state = %s", (state,))
        size += cur.fetchone()[0]
        print(f"  row data: {size / 1e6:,.1f} MB, {size / max(n, 1):,.0f} bytes per business (indexes add roughly 1.5-2x)")
        cur.execute("select coalesce(est_method, ''), count(*) from businesses where state = %s group by 1 order by 2 desc", (state,))
        print("  estimate basis:", cur.fetchall())
        cur.execute("""select count(*) filter (where lat is not null), count(*) filter (where coalesce(owner_name, '') <> ''),
                              count(*) filter (where website is not null), percentile_cont(0.5) within group (order by est_revenue_mid)
                       from businesses where state = %s""", (state,))
        pins, owners, sites, med = cur.fetchone()
        print(f"  on a map pin: {pins:,}  with owner: {owners:,}  with website: {sites:,}  median revenue: ${(med or 0):,.0f}")
        cur.execute("select count(*) from map_points p join businesses b on b.id = p.id where b.state = %s", (state,))
        shown = cur.fetchone()[0]
        print(f"  map points shown: {shown:,}" + ("   <-- SHOULD BE 0 FOR A PILOT STATE" if state not in LAUNCHED and shown else ""))
        cur.execute("select s.source, count(*) from business_sources s join businesses b on b.biz_key = s.biz_key "
                    "where b.state = %s group by 1 order by 2 desc", (state,))
        print("  public records:", cur.fetchall())
        # Accuracy: PPP-based estimates against revenue reported on Form 990 or to the SEC (same as accuracy_probe).
        cur.execute("""
            select distinct on (b.biz_key) (s.data ->> 'revenue')::numeric, b.est_revenue_mid, b.est_revenue_by_employees,
                   b.est_revenue_by_payroll, left(coalesce(b.naics, ''), 2)
            from business_sources s join businesses b on b.biz_key = s.biz_key
            where b.state = %s and s.source in ('irs990', 'sec') and (s.data ->> 'revenue')::numeric > 100000
              and (b.est_revenue_by_employees > 0 or b.est_revenue_by_payroll > 0)
            order by b.biz_key, s.source""", (state,))
        rows = cur.fetchall()
        shown_r = [float(m) / float(a) for a, m, *_ in rows if m and a]
        blend = []
        for a, _, e, p, _ in rows:
            vals = [float(v) for v in (e, p) if v and float(v) > 0]
            if vals:
                blend.append(math.exp(sum(math.log(v) for v in vals) / len(vals)) / float(a))
        print(f"  accuracy, shown estimate: {summary(shown_r)}")
        print(f"  accuracy, raw blend:      {summary(blend)}")
        non81 = [float(m) / float(a) for a, m, _, _, s in rows if m and a and s != "81"]
        print(f"  accuracy, shown, excluding religious/civic (81): {summary(non81)}")
