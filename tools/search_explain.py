"""EXPLAIN ANALYZE the search page's query for a broad word ("construction") to see where the time goes.
Prints plans and timings only."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
Q = os.environ.get("Q", "construction")
W = Q.upper()
SQL = """
explain (analyze, buffers, timing)
select id, name, city, state, owner_name, naics, industry, est_revenue_mid, est_value_mid from businesses
where state = any(%(st)s) and (search @@ websearch_to_tsquery('simple', %(q)s) or (name_norm ~ %(re)s)
   or (%(qn)s <%% name_norm and word_similarity(%(qn)s, name_norm) >= 0.8))
  and coalesce(est_method, '') <> 'branch'
order by (name_norm ~ %(re)s)::int desc, word_similarity(%(q)s, name) desc, est_revenue_mid desc nulls last limit 25
"""
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    for _ in range(2):
        cur.execute(SQL, {"st": LAUNCHED, "q": Q, "qn": W, "re": "\\m" + W})
        for (line,) in cur.fetchall():
            print(line)
        print("-----")
    cur.execute("select count(*) from businesses where state = any(%s) and name_norm ~ %s", (LAUNCHED, "\\m" + W))
    print("matching names:", cur.fetchone()[0])
