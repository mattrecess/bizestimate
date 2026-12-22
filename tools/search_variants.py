"""Time variants of the broad-word search to see whether row reads or per-row work cost the most.
Timings only."""
import json
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

ST = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
P = {"st": ST, "q": "construction", "qn": "CONSTRUCTION", "re": "\\mCONSTRUCTION"}
MATCH = """(search @@ websearch_to_tsquery('simple', %(q)s) or name_norm ~ %(re)s
            or (%(qn)s <%% name_norm and word_similarity(%(qn)s, name_norm) >= 0.8))"""
V = {
    "current": f"""select id from businesses where state = any(%(st)s) and {MATCH} and coalesce(est_method,'') <> 'branch'
        order by (name_norm ~ %(re)s)::int desc, word_similarity(%(q)s, name) desc, est_revenue_mid desc nulls last limit 25""",
    "count only": f"select count(*) from businesses where state = any(%(st)s) and {MATCH} and coalesce(est_method,'') <> 'branch'",
    "sort by revenue only": f"""select id from businesses where state = any(%(st)s) and {MATCH} and coalesce(est_method,'') <> 'branch'
        order by est_revenue_mid desc nulls last limit 25""",
    "tsvector only, revenue": """select id from businesses where search @@ websearch_to_tsquery('simple', %(q)s)
        order by est_revenue_mid desc nulls last limit 25""",
    "ids from index only": "select count(*) from businesses where search @@ websearch_to_tsquery('simple', %(q)s) or name_norm ~ %(re)s",
}
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    for name, q in V.items():
        ts = []
        for _ in range(3):
            t = time.perf_counter(); cur.execute(q, P); cur.fetchall(); ts.append((time.perf_counter() - t) * 1000)
        print(f"{name:28s} {' '.join(f'{x:6.0f}' for x in ts)} ms")
    cur.execute("select pg_column_size(search), length(search::text) from businesses where search is not null limit 1")
    print("tsvector sample size:", cur.fetchone())
