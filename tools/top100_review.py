"""Apply the Top 100 review: hide companies that aren't private, independent and based in the state (public companies
and their subsidiaries, foreign-owned units, tribal enterprises, divisions, nonprofits, people's names, out-of-state
companies, and a few clear estimate errors), then publish each state's list. Ids only; reversible in /admin."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg
from load import database_url

HIDE = {
    "OK": [1374571, 5192766, 1415972, 1395433, 9850033, 5193099, 9841436, 1417333, 1328820, 1430661, 5192850, 1297010,
           5193402, 1290162, 1301498, 1301588, 9798033, 1283730],
    "TX": [12220925, 12217155, 12211888, 12213956, 12219688, 12219985, 12225314, 12228691, 12214618, 12220195, 12210780,
           12220835, 12221447, 12212200, 12212099, 12211906, 12214566, 12219790, 12219842, 12217225, 12210801, 12222672,
           12217231, 12215666, 12230064, 12217172, 12219266, 12219741, 12220476, 12214114, 12213631, 12225512, 12587027,
           12220822, 12218189, 12610232, 12229991, 12226997, 12220483, 12220344, 12217144, 12229981, 12597332, 12114630, 12114401, 12114230, 12289613, 12289599, 12213203, 12575140],
    "KS": [10696164, 10742496, 10695638, 10745549, 10695461, 10692012, 10728695, 10742444, 10696246, 10694969, 10694968,
           10695726, 10696140, 10692015, 10695017, 10743975, 10695472, 10695388, 10695155],
    "AR": [10835229, 10833690, 10833790, 10833596, 10814684, 10819835, 10794831, 10835068, 10813905],
    "MO": [10988909, 10989218, 10891315, 10987022, 10891964, 10891267, 10892885, 10891731, 10892958, 10891778, 10902352,
           10892462, 10891674, 10919426],
    "IA": [11131069, 11076659, 11076027, 11129545, 11077782, 11076017, 11103375, 11095815],
    "NE": [11265569, 11262983, 11184628, 11185088, 11184895, 11184917],
    "CO": [11328822, 11331188, 11372448, 11331296, 11332069, 11330242, 11329775, 11331210, 11328803, 11330147, 11333012,
           11333570, 11333114, 11328825, 11328789, 11331237, 11332770, 11329093, 11332643, 11329747, 11331220, 11372825,
           11331189, 11331295, 11332493, 11329376, 11332887, 11336132, 11332623, 11331724, 11333647, 11337881, 11331117, 11330155],
    "LA": [11744625, 11744652, 11745238, 11743920, 11733997, 11758398, 11744168],
    "NM": [11885280, 11897949, 11899950, 11892267, 11883738, 11888713, 11912095, 11889009, 11884579],
}
PUBLISH = True   # second pass done: the companies that moved up into the gaps were reviewed too

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("create table if not exists top100_hidden (id bigint primary key, hidden_at timestamptz not null default now())")
    for st, ids in HIDE.items():
        cur.execute("select count(*) from businesses where id = any(%s) and state = %s", (ids, st))
        found = cur.fetchone()[0]
        cur.executemany("insert into top100_hidden (id) values (%s) on conflict do nothing", [(i,) for i in ids])
        if not PUBLISH:
            print(f"{st}: hid {len(ids)} ({found} matched this state's businesses)")
            continue
        key = "top100_published" if st == "OK" else f"top100_published_{st}"
        cur.execute("""insert into etl_state (key, value, updated_at) values (%s, 'true'::jsonb, now())
                       on conflict (key) do update set value = excluded.value, updated_at = now()""", (key,))
        print(f"{st}: hid {len(ids)} ({found} matched this state's businesses); published")
