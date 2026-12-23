"""Weekly refresh of the launched states other than Oklahoma (which the data load refreshes nightly).

    python etl/rotation.py pick         -> the states to refresh tonight, e.g. "NE IA"
    python etl/rotation.py done NE      -> record that NE was refreshed

Each night the pilot workflow refreshes the states refreshed longest ago: their free public records (Form
990, SEC, SBA loans, contracts, DOT, years in business) and a reload that matches them, the newest 401(k)
headcounts and map data to the businesses. Picking by "longest ago" instead of by weekday means a night
GitHub skips or a failed run just moves that state to the next night. A night's states are kept within
about 3 hours of work, well inside GitHub's 6-hour limit.
"""
import json
import sys

import psycopg

from load import database_url
from states import launched

# Rough hours for records + reload (Texas measured about 3; most states well under 1).
HOURS = {"TX": 3.0, "CO": 2.0, "MO": 1.5, "LA": 1.5}
BUDGET = 3.0
KEY = "state_refreshed"


def refreshed(cur):
    cur.execute("select value from etl_state where key = %s", (KEY,))
    row = cur.fetchone()
    return row[0] if row and isinstance(row[0], dict) else {}


def pick(cur):
    seen = refreshed(cur)
    queue = sorted((st for st in launched() if st != "OK"), key=lambda st: (seen.get(st, ""), st))
    out, used = [], 0.0
    for st in queue:
        h = HOURS.get(st, 1.0)
        if out and used + h > BUDGET:
            break
        out.append(st)
        used += h
    return out


def done(cur, st):
    cur.execute("""insert into etl_state (key, value, updated_at) values (%s, %s, now())
                   on conflict (key) do update set value = coalesce(etl_state.value, '{}'::jsonb) || excluded.value, updated_at = now()""",
                (KEY, json.dumps({st: __import__("datetime").datetime.utcnow().isoformat(timespec="minutes")})))


if __name__ == "__main__":
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        if sys.argv[1:2] == ["pick"]:
            print(" ".join(pick(cur)))
        elif sys.argv[1:2] == ["done"] and len(sys.argv) == 3:
            done(cur, sys.argv[2].upper())
            print(f"rotation: {sys.argv[2].upper()} refreshed", file=sys.stderr)
        else:
            sys.exit(__doc__)
