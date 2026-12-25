"""Where people look up owners on SeeBITDA: owner searches, owner lookups and contact reveals, grouped by the
business's state and city, plus the month-by-month trend. Counts only (public log: no users, no businesses)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402

TABLES = [("owner_search_log", "owner/leadership web searches", "searched_at"),
          ("owner_lookups", "owner lookups", "created_at"), ("owner_contact_reveals", "contact reveals", "revealed_at")]
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("select table_name from information_schema.tables where table_schema = 'public'")
    have = {r[0] for r in cur.fetchall()}
    parts = [f"select '{label}' as kind, biz_key from {t}" for t, label, _ in TABLES if t in have]
    union = " union all ".join(parts)
    for t, label, ts in TABLES:
        if t in have:
            cur.execute("select column_name from information_schema.columns where table_name = %s", (t,))
            cols = {r[0] for r in cur.fetchall()}
            ts = ts if ts in cols else next((c for c in cols if c.endswith("_at")), None)
            span = f"min({ts})::date, max({ts})::date" if ts else "null, null"
            cur.execute(f"select count(*), count(distinct biz_key), {span} from {t}")
            print(f"{label}: {cur.fetchone()}  (events, businesses, first, last)")
    cur.execute(f"""select coalesce(b.state, '?'), count(*), count(distinct x.biz_key)
                    from ({union}) x left join businesses b on b.biz_key = x.biz_key group by 1 order by 2 desc""")
    print("\nby state (events, businesses):")
    for r in cur.fetchall(): print("  ", *r)
    cur.execute(f"""select coalesce(initcap(b.city), '?') || ', ' || coalesce(b.state, '?'), count(*), count(distinct x.biz_key)
                    from ({union}) x left join businesses b on b.biz_key = x.biz_key group by 1 order by 2 desc limit 25""")
    print("\ntop cities (events, businesses):")
    for r in cur.fetchall(): print("  ", *r)
    cur.execute(f"""select x.kind, coalesce(b.industry, '?'), count(*) from ({union}) x
                    left join businesses b on b.biz_key = x.biz_key group by 1, 2 order by 3 desc limit 15""")
    print("\ntop industries:")
    for r in cur.fetchall(): print("  ", *r)
    if "owner_search_log" in have:
        cur.execute("select to_char(searched_at, 'YYYY-MM'), count(*) from owner_search_log group by 1 order by 1")
        print("\nowner searches by month:", cur.fetchall())
