"""Browser crashes reported by the site (web/app/api/client-error): the latest 30, with page path, message and
the top of the stack. No user details are stored. Run via the DB probe workflow."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select to_regclass('client_errors')")
    if not cur.fetchone()[0]:
        print("no crashes reported yet (table not created)")
        raise SystemExit
    cur.execute("select count(*), count(*) filter (where at > now() - interval '1 day') from client_errors")
    print("reported crashes (all, last day):", cur.fetchone())
    cur.execute("select at, build, path, message, stack from client_errors order by at desc limit 30")
    for at, build, path, msg, stack in cur.fetchall():
        print(f"\n{at:%Y-%m-%d %H:%M} build {build} {path}\n  {msg}\n  " + "\n  ".join((stack or "").split("\n")[:6]))
