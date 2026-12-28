"""Publish every launched state's Top 100 (the owner's OK, Dec 28): etl_state top100_published_<ST> = true, the
same flag the admin page's Publish button sets. Prints the states changed."""
import json
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
key = lambda st: "top100_published" if st == "OK" else f"top100_published_{st}"  # noqa: E731
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("select key from etl_state where key like 'top100_published%%' and value #>> '{}' = 'true'")
    done = {r[0] for r in cur.fetchall()}
    new = [st for st in LAUNCHED if key(st) not in done]
    for st in new:
        cur.execute("insert into etl_state (key, value, updated_at) values (%s, %s, now()) on conflict (key) do update "
                    "set value = excluded.value, updated_at = now()", (key(st), json.dumps("true")))
    conn.commit()
    print(f"published {len(new)}: {' '.join(new)}")
