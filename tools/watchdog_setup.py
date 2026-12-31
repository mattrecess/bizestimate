"""Installs the site watchdog (db/watchdog.sql) and schedules it every minute with pg_cron. Prints counts only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, autocommit=True) as conn, conn.cursor() as cur:
    cur.execute("select current_database(), (select setting from pg_settings where name = 'cron.database_name')")
    print("database / cron database:", cur.fetchone())
    cur.execute("create extension if not exists pg_cron")
    cur.execute(open("db/watchdog.sql").read())
    cur.execute("select site_watchdog()")
    cur.execute("select cron.unschedule('site-watchdog') where exists (select 1 from cron.job where jobname = 'site-watchdog')")
    cur.execute("select cron.schedule('site-watchdog', '* * * * *', 'select site_watchdog()')")
    cur.execute("select jobname, schedule, active from cron.job where jobname = 'site-watchdog'")
    print("scheduled:", cur.fetchone())
    cur.execute("select at, active, idle_in_tx, stuck_waiting, stuck_idle_tx, ended, total from conn_watch order by at desc limit 1")
    print("first record:", cur.fetchone())
