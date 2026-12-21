"""After launching a state (web/lib/launched-states.json): rebuild map_points and map_cells so the launched
states' businesses appear on the map now rather than after the next nightly load, then submit their pages to
IndexNow (up to its daily limit; the rest go on later nights). Counts only. Run via the DB probe workflow."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

import indexnow  # noqa: E402
import map_tables  # noqa: E402
import states  # noqa: E402
from load import database_url  # noqa: E402

with psycopg.connect(database_url()) as conn:
    with conn.cursor() as cur:
        print("launched:", states.launched(cur), flush=True)
    map_tables.refresh(conn, "OK")
    conn.commit()
    with conn.cursor() as cur:
        cur.execute("select b.state, count(*) from map_points p join businesses b using (id) group by 1 order by 2 desc")
        print("map points by state:", cur.fetchall(), flush=True)
indexnow.main()
