"""Times the industry-value page queries (main stats, top states, top cities) for a few industries. Counts and timings only."""
import os, time, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
TESTS = {"Funeral homes": ["8122"], "Restaurants": ["7225"], "Plumbing, heating & AC": ["23822"]}
def match(codes):
    return " or ".join(f"(naics like '{c}%%' or (length(naics) between 4 and 5 and '{c}' like naics || '%%'))" for c in codes)
NP = "biz_key not in (select biz_key from business_sources where source in ('sec', 'public_listed'))"
with psycopg.connect(url, prepare_threshold=None) as con:
    con.execute("set statement_timeout = 60000")
    for label, codes in TESTS.items():
        w = f"not is_individual and coalesce(est_method, '') <> 'branch' and ({match(codes)}) and {NP}"
        for name, q in [
            ("main", f"select count(*), percentile_cont(0.5) within group (order by est_revenue_mid) filter (where est_revenue_mid > 0), count(*) filter (where sell_score >= 40) from businesses where {w}"),
            ("states", f"select state, count(*) from businesses where {w} group by 1 order by 2 desc limit 10"),
            ("cities", f"select initcap(lower(city)), state, count(*) from businesses where {w} and coalesce(city,'') <> '' group by 1,2 order by 3 desc limit 10"),
        ]:
            t = time.time(); r = con.execute(q).fetchall(); print(f"{label:28} {name:7} {time.time()-t:6.2f} s  rows {len(r)}  first {r[0][:1] if name=='main' else ''}")
