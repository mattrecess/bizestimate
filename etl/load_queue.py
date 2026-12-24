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


def lanes_allowed(cur):
    """Two loads at once only on a database with 16 GB or more of memory (Supabase XL and up: shared_buffers >= 4GB);
    on a smaller one a second load would slow the live site."""
    cur.execute("show shared_buffers")
    v = cur.fetchone()[0].strip().upper()
    gb = float(v[:-2]) / (1 if v.endswith("GB") else 1024 if v.endswith("MB") else 1024 ** 2)
    return 2 if gb >= 4 else 1


def free_lanes(lanes):
    """Lanes free to start a load in, or (None, reason) to wait: never while the nightly etl/enrich runs or any
    run waits in a queue (a newer pending run in a concurrency group cancels an older one)."""
    for wf in ("etl.yml", "enrich.yml"):
        for run in gh(f"/workflows/{wf}/runs?per_page=10")["workflow_runs"]:
            if run["status"] != "completed":
                return None, f"{wf} run {run['id']} is {run['status']}"
    used = set()
    for run in gh("/workflows/pilot.yml/runs?per_page=20")["workflow_runs"]:
        if run["status"] == "in_progress":
            used.add("2" if run.get("display_title", "").endswith("lane 2") else "1")
        elif run["status"] != "completed":
            return None, f"pilot run {run['id']} is {run['status']}"
    free = [l for l in ("1", "2")[:lanes] if l not in used]
    return free, None if free else f"all {lanes} lane(s) busy"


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
            *words, hours = raw.split()
            states = [w for w in words if len(w) == 2 and w.isupper()]
            phases = [w for w in words if w not in states]
            out.append((" ".join(states), " ".join(phases), float(hours), raw))
    return out


def tick():
    # Started by a pilot run's last step: wait for that run to finish so its lane counts as free.
    finished = os.environ.get("FINISHED_RUN", "").strip()
    for _ in range(40 if finished.isdigit() else 0):
        if gh(f"/runs/{finished}")["status"] == "completed":
            break
        time.sleep(15)
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("select value from etl_state where key = %s", (KEY,))
        row = cur.fetchone()
        state = row[0] if row else {}

        def save():
            cur.execute("""insert into etl_state (key, value, updated_at) values (%s, %s::jsonb, now())
                           on conflict (key) do update set value = excluded.value, updated_at = now()""", (KEY, json.dumps(state)))
            conn.commit()

        # A line given to retry (after a fix): two more tries.
        retry = os.environ.get("RETRY_LINE", "").strip()
        if retry and state.get(retry, {}).get("status") == "failed":
            state[retry] = {"status": "retry", "tries": 0}
            print(f"{retry}: queued again")
        # Finished runs: done, or retried once.
        for line, s in state.items():
            if s.get("status") == "started":
                run = gh(f"/runs/{s['run']}")
                if run["status"] == "completed":
                    ok = run["conclusion"] == "success"
                    s["status"] = "done" if ok else ("failed" if s.get("tries", 1) >= 2 else "retry")
                    print(f"{line}: run {s['run']} {run['conclusion']} -> {s['status']}")
        save()
        lanes = lanes_allowed(cur)
        free, reason = free_lanes(lanes)
        if not free:
            print(f"Waiting ({lanes} lane(s)): {reason}")
            return
        for lane in free:
            if not start_next(state, save, lane):
                break


def start_next(state, save, lane):
    todo = [l for l in lines() if state.get(l[3], {}).get("status") not in ("done", "failed", "started")]
    if not todo:
        print("Queue empty: nothing to start")
        return False
    states, phases, hours, line = todo[0]
    if not clear_of_nightly(hours):
        print(f"Waiting: {line} ({hours}h) would overlap the nightly update")
        return False
    if True:
        before = gh("/workflows/pilot.yml/runs?per_page=1")["workflow_runs"]
        before = before[0]["id"] if before else 0
        gh("/workflows/pilot.yml/dispatches", {"ref": "main", "inputs": {"states": states, "phases": phases, "lane": lane}})
        run_id = None
        for _ in range(20):
            time.sleep(6)
            latest = gh("/workflows/pilot.yml/runs?per_page=1")["workflow_runs"]
            if latest and latest[0]["id"] != before:
                run_id = latest[0]["id"]
                break
        tries = state.get(line, {}).get("tries", 0) + 1
        state[line] = {"run": run_id, "status": "started", "tries": tries, "lane": lane,
                       "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes")}
        save()
        print(f"Started {line} in lane {lane}: run {run_id} (try {tries})")
        left = [l[3] for l in todo[1:]]
        print(f"Still queued ({len(left)}): {', '.join(left)}")
        return True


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
