"""Before dropping the trigram index on name: does the misspelling match on name_norm find what the one on
name did? Prints counts and top names (public business names) for a few misspelled queries."""
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402


def norm(q):
    w = re.sub(r"[^A-Z0-9]+", " ", q.upper()).strip()
    return re.sub(r"\b([A-Z0-9]) (?=[A-Z0-9]\b)", r"\1", w)


QUERIES = ["minick materails", "tru solutions", "jk janitorial", "devon enrgy", "candy creek", "quiktrip",
           "love's travel stops", "hensel phelps", "o'reilly auto", "smith & sons"]
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '60s'")
    for q in QUERIES:
        qn = norm(q)
        cur.execute("""select id, name from businesses where %s <%% name and word_similarity(%s, name) >= 0.8
                       order by word_similarity(%s, name) desc, est_revenue_mid desc nulls last limit 200""", (q, q, q))
        old = cur.fetchall()
        cur.execute("""select id, name from businesses where %s <%% name_norm and word_similarity(%s, name_norm) >= 0.8
                       order by word_similarity(%s, name_norm) desc, est_revenue_mid desc nulls last limit 200""", (qn, qn, qn))
        new = cur.fetchall()
        o, n = {i for i, _ in old}, {i for i, _ in new}
        top_old = [i for i, _ in old[:10]]
        print(f"{q!r}: old {len(o)}, new {len(n)}, both {len(o & n)}, old top-10 found by new {sum(i in n for i in top_old)}/{len(top_old)}")
        print("   only old:", [nm for i, nm in old if i not in n][:4], " only new:", [nm for i, nm in new if i not in o][:4])
