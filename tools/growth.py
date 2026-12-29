"""Sign-ups, Pro, claims and saved items by day (counts only; no emails or names)."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select count(*), count(*) filter (where plan <> 'free') from users")
    print("users total %s, paid %s" % cur.fetchone())
    cur.execute("""select d::date, (select count(*) from users where created_at::date = d::date),
                          (select count(*) from users where last_sign_in::date = d::date),
                          (select count(*) from estimate_corrections where created_at::date = d::date)
                   from generate_series(current_date - 13, current_date, interval '1 day') d order by 1""")
    print("date | new users | signed in | corrections/claims")
    for r in cur.fetchall():
        print(" | ".join(str(x) for x in r))
    cur.execute("select count(*) from user_saved_businesses where created_at > now() - interval '7 days'")
    print("saved businesses last 7 days:", cur.fetchone()[0])
