"""Start the next pilot run from etl/load_queue.txt when nothing else is loading. Run by the Load queue workflow
after every pilot run and every 30 minutes, so loading continues on its own (no machine has to stay up).

Each line's progress is kept in etl_state "load_queue" ({line: {"run": id, "status": started|done|failed, "tries": n}}):
a started run that finished is marked done (success) or retried once (failure, then skipped and reported).
Never starts a run while any etl, enrich or pilot run is queued or running (a newer pending run in the "etl" group
would cancel an older one), or one that would overlap the nightly update (08:45-13:00 UTC).

    python etl/load_queue.py tick
"""
import datetime
import json
import os
import sys
import time
import urllib.request

import psycopg

from load import database_url

QUEUE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "load_queue.txt")
API = f"https://api.github.com/repos/{os.environ.get('GITHUB_REPOSITORY', 'mattrecess/bizestimate')}/actions"
NIGHTLY = (8 * 60 + 45, 13 * 60)   # minutes after midnight UTC
KEY = "load_queue"


def gh(path, data=None):
    req = urllib.request.Request(f"{API}{path}", data=json.dumps(data).encode() if data is not None else None,
                                 method="POST" if data is not None else "GET",
                                 headers={"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}",
                                          "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
        return json.loads(body) if body else {}


def busy():
    """Any etl, enrich or pilot run queued, waiting or running."""
    for wf in ("etl.yml", "enrich.yml", "pilot.yml"):
        for run in gh(f"/workflows/{wf}/runs?per_page=10")["workflow_runs"]:
            if run["status"] != "completed":
                return f"{wf} run {run['id']} is {run['status']}"
    return None


def clear_of_nightly(hours, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    start = now.hour * 60 + now.minute
    end = start + int(hours * 60) + 15   # a margin for setup and slow days
    lo, hi = NIGHTLY
    return not any(s < hi + day and end > lo + day for day in (0, 1440) for s in (start,))


def lines():
    out = []
    for raw in open(QUEUE):
        raw = raw.split("#")[0].strip()
        if raw:
            *states, phases, hours = raw.split()
            out.append((" ".join(states), phases, float(hours), raw))
    return out


def tick():
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("select value from etl_state where key = %s", (KEY,))
        row = cur.fetchone()
        state = row[0] if row else {}

        def save():
            cur.execute("""insert into etl_state (key, value, updated_at) values (%s, %s::jsonb, now())
                           on conflict (key) do update set value = excluded.value, updated_at = now()""", (KEY, json.dumps(state)))
            conn.commit()

        # Finished runs: done, or retried once.
        for line, s in state.items():
            if s.get("status") == "started":
                run = gh(f"/runs/{s['run']}")
                if run["status"] == "completed":
                    ok = run["conclusion"] == "success"
                    s["status"] = "done" if ok else ("failed" if s.get("tries", 1) >= 2 else "retry")
                    print(f"{line}: run {s['run']} {run['conclusion']} -> {s['status']}")
        save()
        reason = busy()
        if reason:
            print(f"Waiting: {reason}")
            return
        todo = [l for l in lines() if state.get(l[3], {}).get("status") not in ("done", "failed", "started")]
        if not todo:
            print("Queue empty: nothing to start")
            return
        states, phases, hours, line = todo[0]
        if not clear_of_nightly(hours):
            print(f"Waiting: {line} ({hours}h) would overlap the nightly update")
            return
        before = gh("/workflows/pilot.yml/runs?per_page=1")["workflow_runs"]
        before = before[0]["id"] if before else 0
        gh("/workflows/pilot.yml/dispatches", {"ref": "main", "inputs": {"states": states, "phases": phases}})
        run_id = None
        for _ in range(20):
            time.sleep(6)
            latest = gh("/workflows/pilot.yml/runs?per_page=1")["workflow_runs"]
            if latest and latest[0]["id"] != before:
                run_id = latest[0]["id"]
                break
        tries = state.get(line, {}).get("tries", 0) + 1
        state[line] = {"run": run_id, "status": "started", "tries": tries,
                       "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes")}
        save()
        print(f"Started {line}: run {run_id} (try {tries})")
        left = [l[3] for l in todo[1:]]
        print(f"Still queued ({len(left)}): {', '.join(left)}")


if __name__ == "__main__":
    if sys.argv[1:] == ["tick"]:
        tick()
    elif sys.argv[1:] == ["status"]:
        with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
            cur.execute("select value from etl_state where key = %s", (KEY,))
            row = cur.fetchone()
            print(json.dumps(row[0] if row else {}, indent=1))
    else:
        sys.exit(__doc__)
