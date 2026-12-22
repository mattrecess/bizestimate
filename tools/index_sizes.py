"""Every index over 1 MB: size, scans since stats reset, and its definition; plus table heap/toast/index totals.
Counts and sizes only. Helps find unused or duplicate indexes to drop before a big state (Texas)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("select stats_reset from pg_stat_database where datname = current_database()")
    print("stats since:", cur.fetchone()[0])
    cur.execute("""
        select s.relname, s.indexrelname, pg_size_pretty(pg_relation_size(s.indexrelid)), s.idx_scan,
               pg_get_indexdef(s.indexrelid)
        from pg_stat_user_indexes s where pg_relation_size(s.indexrelid) > 1024 * 1024
        order by pg_relation_size(s.indexrelid) desc""")
    for t, i, size, scans, d in cur.fetchall():
        print(f"{size:>8} {scans:>10} {t}.{i}: {d.split(' USING ')[1] if ' USING ' in d else d}")
    print()
    cur.execute("""
        select relname, pg_size_pretty(pg_table_size(oid)), pg_size_pretty(pg_indexes_size(oid)),
               pg_size_pretty(pg_total_relation_size(oid))
        from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace
        order by pg_total_relation_size(oid) desc limit 15""")
    for r in cur.fetchall():
        print("table {} heap+toast {} indexes {} total {}".format(*r))
    cur.execute("""select attname, avg_width from pg_stats where tablename = 'businesses' order by avg_width desc limit 15""")
    print("widest businesses columns:", cur.fetchall())
