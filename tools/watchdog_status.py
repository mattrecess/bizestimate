"""Site watchdog status: is the job running, recent connection records, and how many stuck connections it ended. Counts only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("""select count(*), count(*) filter (where status = 'succeeded'), max(start_time) from cron.job_run_details d
                   join cron.job j using (jobid) where j.jobname = 'site-watchdog' and d.start_time > now() - interval '1 hour'""")
    print("runs last hour (total, succeeded, latest):", cur.fetchone())
    cur.execute("select coalesce(sum(ended), 0), max(stuck_waiting + stuck_idle_tx), max(total) from conn_watch where at > now() - interval '24 hours'")
    print("last 24 h: ended, max stuck at once, max website connections:", cur.fetchone())
    cur.execute("select to_char(at, 'HH24:MI'), active, idle_in_tx, stuck_waiting, stuck_idle_tx, ended, total from conn_watch order by at desc limit 10")
    print("recent (time, active, idle_in_tx, stuck_waiting, stuck_idle_tx, ended, total):")
    for r in cur.fetchall(): print("  ", r)
