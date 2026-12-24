"""What each launched state has on its businesses: the share of businesses with each kind of information, and how
many carry each public-records source. Counts and percentages only (public log)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

FIELDS = {
    "employee count": "jobs_reported is not null or est_employees is not null",
    "revenue/EBITDA/value": "est_revenue_mid is not null",
    "NAICS industry": "coalesce(naics, '') <> ''",
    "pin on building/rooftop/place": "geo_precision in ('rooftop','building','place','address')",
    "pin at ZIP only": "geo_precision = 'zip'",
    "website": "coalesce(website, '') <> ''",
    "listed phone": "coalesce(phone, '') <> '' or coalesce(site_phone, '') <> ''",
    "company email": "coalesce(site_email, '') <> ''",
    "owner name": "coalesce(owner_name, '') <> ''",
    "founded year": "founded_year is not null",
    "likely to sell (score>=40)": "sell_score >= 40",
    "PPP loan record": "coalesce(total_ppp_amount, 0) > 0",
    "part of a parent company": "coalesce(parent_key, '') <> ''",
}

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("select column_name from information_schema.columns where table_name = 'businesses'")
    cols = {r[0] for r in cur.fetchall()}
    if "founded_year" not in cols:
        FIELDS.pop("founded year")
    if "est_employees" not in cols:
        FIELDS["employee count"] = "jobs_reported is not null"
    states = ["OK", "TX", "KS", "AR", "MO", "IA", "NE", "CO", "LA", "NM", "WY"]
    sel = ", ".join(f"round(100.0 * count(*) filter (where {w}) / greatest(count(*), 1), 1)" for w in FIELDS.values())
    cur.execute(f"select state, count(*), {sel} from businesses where state = any(%s) and not is_nonprofit group by 1",
                (states,))
    rows = {r[0]: r[1:] for r in cur.fetchall()}
    order = [s for s in states if s in rows]
    print("%-32s" % "share of businesses (%)" + "".join("%8s" % s for s in order))
    print("%-32s" % "businesses" + "".join("%8d" % rows[s][0] for s in order))
    for i, label in enumerate(FIELDS):
        print("%-32s" % label + "".join("%8s" % rows[s][i + 1] for s in order))
    cur.execute("""select b.state, s.source, count(distinct b.id) from business_sources s
                   join businesses b on b.biz_key = s.biz_key where b.state = any(%s) group by 1, 2""", (states,))
    src = {}
    for st, so, n in cur.fetchall():
        src.setdefault(so, {})[st] = n
    print("\nbusinesses with each source (count)")
    for so in sorted(src, key=lambda k: -src[k].get("OK", 0)):
        print("%-32s" % so[:32] + "".join("%8d" % src[so].get(s, 0) for s in order))
