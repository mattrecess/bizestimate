"""Search page ranking: all matches vs only the 300 highest-revenue matches. Same top 25? How fast?
Prints overlap counts, timings and the first differing (public) business names."""
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

ST = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
QUERIES = ["construction", "smith", "oil", "bank", "services", "plumbing", "smith construction", "minick materials",
           "tru solutions", "jk janitorial", "candy creek", "devon", "love's travel stops", "the", "a"]


def words(q):
    w = re.sub(r"[^A-Z0-9]+", " ", q.upper()).strip()
    return re.sub(r"\b([A-Z0-9]) (?=[A-Z0-9]\b)", r"\1", w).split()[:8]


def build(q):
    ws = words(q)
    allw = " and ".join(f"name_norm ~ %(w{i})s" for i in range(len(ws))) or "false"
    matched = " + ".join(f"(name_norm ~ %(w{i})s)::int" for i in range(len(ws))) or "0"
    params = {"st": ST, "q": q, "qn": " ".join(ws), **{f"w{i}": "\\m" + w for i, w in enumerate(ws)}}
    match = f"""state = any(%(st)s) and coalesce(est_method,'') <> 'branch' and (search @@ websearch_to_tsquery('simple', %(q)s)
        or ({allw}) or (%(qn)s <%% name_norm and word_similarity(%(qn)s, name_norm) >= 0.8))"""
    rank = f"{matched} desc, word_similarity(%(q)s, name) desc, est_revenue_mid desc nulls last"
    full = f"select id, name from businesses where {match} order by {rank} limit 25"
    capped = f"""with c as materialized (select id, name, name_norm, est_revenue_mid from businesses where {match}
                 order by est_revenue_mid desc nulls last limit 300)
                 select id, name from c order by {rank} limit 25"""
    return full, capped, params


def timed(cur, sql, p):
    best, rows = 1e9, None
    for _ in range(2):
        t = time.perf_counter(); cur.execute(sql, p); rows = cur.fetchall(); best = min(best, (time.perf_counter() - t) * 1000)
    return rows, best


with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '60s'")
    for q in QUERIES:
        full, capped, p = build(q)
        t = time.perf_counter()
        cur.execute("select count(*) from (select 1 from businesses where search @@ websearch_to_tsquery('simple', %s) limit 1000) t", (q,))
        n = cur.fetchone()[0]; tn = (time.perf_counter() - t) * 1000
        a, ta = timed(cur, full, p)
        b, tb = timed(cur, capped, p)
        print(f"    gate: {n} tsvector matches (cap 1000) in {tn:.0f} ms -> {'capped' if n >= 1000 else 'full'} "
              f"= {tn + (tb if n >= 1000 else ta):.0f} ms")
        ia, ib = [i for i, _ in a], [i for i, _ in b]
        same10 = ia[:10] == ib[:10]
        print(f"{q!r:24s} full {ta:6.0f} ms  capped {tb:6.0f} ms  top-25 overlap {len(set(ia) & set(ib)):2d}/{len(ia)}  same top-10 order: {same10}")
        if not same10:
            print("    full:  ", [n for _, n in a[:6]])
            print("    capped:", [n for _, n in b[:6]])
