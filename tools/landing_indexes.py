"""Build the landing-page indexes without blocking the site (CONCURRENTLY), then clear dead rows. Timings only."""
import os
import time

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, autocommit=True, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = 0")
    for name, ddl in [
        ("businesses_state_sell_idx", "on businesses (state, sell_score desc, est_revenue_mid desc nulls last) where sell_score >= 40"),
        ("businesses_state_rev_idx", "on businesses (state, est_revenue_mid desc nulls last)"),
    ]:
        t = time.time()
        cur.execute(f"create index concurrently if not exists {name} {ddl}")
        print(f"{name}: {time.time() - t:.0f} s", flush=True)
    t = time.time()
    cur.execute("vacuum (analyze) businesses")
    print(f"vacuum businesses: {time.time() - t:.0f} s", flush=True)
    cur.execute("select n_dead_tup from pg_stat_user_tables where relname = 'businesses'")
    print("dead rows now:", cur.fetchone()[0])
