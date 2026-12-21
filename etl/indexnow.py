"""Tell Bing (and the other IndexNow search engines) which business pages are new or changed, after a load.

    DATABASE_URL=... python etl/indexnow.py

ChatGPT search and Copilot answer from Bing's index, so this is how a new owner or estimate reaches them in days
rather than weeks. Each page's facts (name, owner, revenue, value) are fingerprinted; pages whose fingerprint
differs from the one last sent are submitted, biggest companies first, up to DAILY_LIMIT a run (the rest go
the next nights). Non-fatal: a failed submission just tries again next run.
"""
import json
import os
import urllib.error
import urllib.request

import psycopg

import states
from load import database_url

KEY = "83a50667a31cf813890968344bdd9737"   # public by design; web/lib/site.ts INDEXNOW_KEY, served at /indexnow.txt
SITE = os.environ.get("SITE_URL", "https://www.seebitda.com").rstrip("/")
DAILY_LIMIT = 10_000
ENDPOINT = "https://api.indexnow.org/indexnow"


def main():
    if not SITE.startswith("https://") or "localhost" in SITE:
        print("IndexNow: not the live site; skipped", flush=True)
        return
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("create table if not exists indexnow_sent (id bigint primary key, fp text not null, sent_at timestamptz not null default now())")
        cur.execute("""
            select b.id, md5(concat_ws('|', b.name, b.owner_name, round(b.est_revenue_mid, -4), round(b.est_value_mid, -4))) as fp
            from businesses b left join indexnow_sent s on s.id = b.id
            where not b.is_individual and coalesce(b.est_method, '') <> 'branch'
              and b.state = any(%(launched)s)
              and (s.fp is null or s.fp <> md5(concat_ws('|', b.name, b.owner_name, round(b.est_revenue_mid, -4), round(b.est_value_mid, -4))))
            order by b.est_value_mid desc nulls last, b.est_revenue_mid desc nulls last
            limit %(limit)s""", {"launched": states.launched(cur), "limit": DAILY_LIMIT})
        rows = cur.fetchall()
        if not rows:
            print("IndexNow: no new or changed pages", flush=True)
            return
        body = json.dumps({"host": SITE.split("//", 1)[1], "key": KEY, "keyLocation": f"{SITE}/indexnow.txt",
                           "urlList": [f"{SITE}/business/{i}" for i, _ in rows]}).encode()
        req = urllib.request.Request(ENDPOINT, data=body, headers={"Content-Type": "application/json; charset=utf-8"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                status = r.status
        except urllib.error.HTTPError as e:
            print(f"IndexNow: submission refused ({e.code}: {e.read()[:200]!r}); will retry next run", flush=True)
            return
        except Exception as e:  # noqa: BLE001
            print(f"IndexNow: submission failed ({e!r}); will retry next run", flush=True)
            return
        # 200 and 202 both mean received (202: key check pending).
        cur.executemany("insert into indexnow_sent (id, fp) values (%s, %s) on conflict (id) do update set fp = excluded.fp, sent_at = now()", rows)
        print(f"IndexNow: submitted {len(rows):,} new or changed pages (HTTP {status})", flush=True)


if __name__ == "__main__":
    main()
