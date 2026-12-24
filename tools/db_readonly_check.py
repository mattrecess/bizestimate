"""Is the database read-only (Supabase does this when the disk is nearly full)? Sizes only."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    for k in ("default_transaction_read_only", "transaction_read_only"):
        cur.execute(f"show {k}"); print(k, cur.fetchone()[0])
    cur.execute("select pg_size_pretty(pg_database_size(current_database()))"); print("db size", cur.fetchone()[0])
    cur.execute("select pg_size_pretty(sum(size)) from pg_ls_waldir()"); print("WAL", cur.fetchone()[0])
    cur.execute("""select slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn))
                   from pg_replication_slots"""); print("slots", cur.fetchall())
    cur.execute("""select relname, pg_size_pretty(pg_total_relation_size(oid)) from pg_class
                   where relnamespace = 'public'::regnamespace and relkind in ('r','m')
                   order by pg_total_relation_size(oid) desc limit 12""")
    for r in cur.fetchall(): print(" ", *r)
    cur.execute("select key, pg_size_pretty(pg_column_size(value)::bigint) from etl_state order by pg_column_size(value) desc limit 6")
    print("etl_state biggest", cur.fetchall())
