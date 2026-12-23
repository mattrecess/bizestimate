"""Aggregate facts for community posts: per launched state and per industry. Counts, medians and multiples only
(no names, no contact data; the log is public)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402
from states import launched  # noqa: E402

L = launched()
LISTED = "not is_individual and coalesce(est_method, '') <> 'branch'"
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '10min'")
    cur.execute(f"""select state, count(*), percentile_cont(0.5) within group (order by est_revenue_mid),
                          count(*) filter (where est_revenue_mid >= 10e6), count(*) filter (where est_revenue_mid >= 50e6),
                          count(*) filter (where sell_score >= 40),
                          count(*) filter (where sell_score >= 40 and est_revenue_mid >= 5e6)
                   from businesses where state = any(%s) and {LISTED} group by 1 order by 2 desc""", (L,))
    print("state | businesses | median revenue | $10M+ | $50M+ | likely to sell | likely to sell & $5M+")
    tot = [0] * 6
    for st, n, med, m10, m50, sell, sell5 in cur.fetchall():
        print(f"{st} | {n:,} | ${med or 0:,.0f} | {m10:,} | {m50:,} | {sell:,} | {sell5:,}")
        for i, v in enumerate((n, 0, m10, m50, sell, sell5)): tot[i] += v
    print("total |", " | ".join(f"{v:,}" for v in tot))
    # Industries by typical value / EBITDA (4-digit NAICS with enough businesses), all launched states
    cur.execute(f"""select left(naics, 4), max(coalesce(industry, '')), count(*),
                          percentile_cont(0.5) within group (order by est_revenue_mid),
                          percentile_cont(0.5) within group (order by est_ebitda_mid / nullif(est_revenue_mid, 0)),
                          percentile_cont(0.5) within group (order by est_value_mid / nullif(est_ebitda_mid, 0))
                       filter (where est_value_mid > 0 and est_ebitda_mid > 0)
                   from businesses where state = any(%s) and {LISTED} and length(coalesce(naics, '')) >= 4
                     and est_revenue_mid > 0 group by 1 having count(*) >= 1000 order by 6 desc nulls last""", (L,))
    rows = cur.fetchall()
    print("\nindustry (4-digit) | businesses | median revenue | median EBITDA margin | median value/EBITDA")
    for code, ind, n, rev, margin, mult in rows[:15] + [("...", "", 0, 0, 0, 0)] + rows[-10:]:
        print(f"{code} {ind[:45]} | {n:,} | ${rev or 0:,.0f} | {(margin or 0):.0%} | {(mult or 0):.1f}x")
    # Owner age signal: businesses 25+ years old with sell signals, by state
    cur.execute(f"""select left(naics, 3), count(*) from businesses where state = any(%s) and {LISTED}
                      and sell_score >= 40 and est_revenue_mid >= 1e6 group by 1 order by 2 desc limit 10""", (L,))
    print("\nlikely to sell, $1M+ revenue, by 3-digit NAICS:", cur.fetchall())
