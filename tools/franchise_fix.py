"""Apply the franchise-location fix (enrich.apply_owners, then apply_signals) to every launched state now, instead of
waiting for each state's next load. Prints counts and chain websites only (the log is public)."""
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

import enrich  # noqa: E402
from load import database_url  # noqa: E402
from states import launched  # noqa: E402

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '30min'")
    chains = enrich.chain_sites(cur)
    print(f"chain/franchisor websites (shared by {enrich.CHAIN_MIN}+ businesses): {len(chains):,}; "
          f"with the chain's own business identified: {sum(1 for v in chains.values() if v):,}")
    cur.execute("select website from businesses where coalesce(website, '') <> '' and not is_individual")
    sizes = Counter(enrich.site_domain(w) for (w,) in cur.fetchall())
    print("largest:", [(d, sizes[d]) for d in sorted(chains, key=lambda d: -sizes[d])[:25]])
    for st in launched():
        cur.execute("""select count(*) filter (where sell_score >= 40), count(*) filter (where coalesce(owner_name, '') <> '')
                       from businesses where state = %s""", (st,))
        sell0, own0 = cur.fetchone()
        with conn.transaction():
            enrich.apply_owners(cur, st)
            enrich.apply_signals(cur, st)
        cur.execute("""select count(*) filter (where sell_score >= 40), count(*) filter (where coalesce(owner_name, '') <> '')
                       from businesses where state = %s""", (st,))
        sell1, own1 = cur.fetchone()
        conn.commit()
        print(f"== {st}: likely to sell {sell0:,} -> {sell1:,}; owners {own0:,} -> {own1:,}", flush=True)
    cur.execute("""select regexp_replace(sig, '[0-9]+', 'N', 'g'), count(*) from businesses b, jsonb_array_elements_text(b.sell_signals) sig
                   where b.state = 'OK' and b.sell_score >= 40 group by 1 order by 2 desc limit 6""")
    print("OK likely-seller signals now:", cur.fetchall())
    cur.execute("""select name, sell_signals from businesses where state = 'OK' and sell_score >= 40
                   and (name ilike '%%ted''s%%' or name ilike '%%mazzio%%' or name ilike '%%carl''s jr%%' or name ilike '%%chester%%') limit 10""")
    print("chain names still listed in OK:", cur.fetchall())
