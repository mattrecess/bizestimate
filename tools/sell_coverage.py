"""Likely-to-sell coverage by state: businesses with a sell_score, and with a score at the filter's threshold. Counts only."""
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '30min'")
    cur.execute("""select state, count(*) filter (where sell_score is not null), count(*) filter (where sell_score >= 50),
                          count(*) filter (where sell_score >= 50 and naics like '5617%%'), count(*)
                   from businesses where state is not null group by 1 order by 2 desc""")
    for st, scored, high, jan, n in cur.fetchall():
        print(f"{st}: scored {scored:,} of {n:,}; score>=50 {high:,}; janitorial>=50 {jan:,}")
