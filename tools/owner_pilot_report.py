"""Owner/website pilot results for one state (PILOT_STATE, default KS): coverage now, by source and by size,
and how often the Form 5500 signer is the same person as an owner found another way. Counts only (public log)."""
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

ST = os.environ.get("PILOT_STATE", "KS").upper()


def last(name):
    w = re.findall(r"[a-z]+", (name or "").lower())
    w = [x for x in w if x not in ("jr", "sr", "ii", "iii", "iv", "md", "dds", "cpa", "esq", "phd")]
    return w[-1] if w else ""


with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("""select count(*), count(*) filter (where coalesce(website,'') <> ''),
                          count(*) filter (where coalesce(owner_name,'') <> ''),
                          count(*) filter (where not is_individual and coalesce(est_method,'') <> 'branch')
                   from businesses where state = %s and not is_nonprofit""", (ST,))
    n, web, own, eligible = cur.fetchone()
    print(f"{ST}: {n:,} businesses (not nonprofits); {eligible:,} not sole proprietors or branches")
    print(f"  website: {web:,} ({100 * web / n:.1f}%)")
    print(f"  owner name: {own:,} ({100 * own / n:.1f}%)")
    cur.execute("""select s.source, count(*) from business_sources s join businesses b on b.biz_key = s.biz_key
                   where b.state = %s and s.source in ('website_find','website_profile','owner_search','form5500_people')
                   group by 1 order by 1""", (ST,))
    for so, c in cur.fetchall():
        print(f"  records from {so}: {c:,}")
    cur.execute("""select coalesce(owner_source, ''), count(*) from businesses
                   where state = %s and coalesce(owner_name,'') <> '' group by 1 order by 2 desc limit 8""", (ST,))
    print("  owner names by where they were found:", [(s[:40], c) for s, c in cur.fetchall()])
    cur.execute("""select case when est_revenue_mid >= 5e6 then '$5M+' when est_revenue_mid >= 1e6 then '$1-5M'
                               when est_revenue_mid >= 250e3 then '$250K-1M' else 'under $250K' end as band,
                          count(*), count(*) filter (where coalesce(website,'') <> ''),
                          count(*) filter (where coalesce(owner_name,'') <> '')
                   from businesses where state = %s and not is_nonprofit group by 1 order by min(est_revenue_mid) desc""", (ST,))
    print("  by size (businesses, % website, % owner):")
    for band, c, w, o in cur.fetchall():
        print(f"    {band:12s} {c:8,}  {100 * w / c:5.1f}%  {100 * o / c:5.1f}%")
    cur.execute("""select b.owner_name, s.data -> 'signer' ->> 'name' from businesses b
                   join business_sources s on s.biz_key = b.biz_key and s.source = 'form5500_people'
                   where b.state = %s and coalesce(b.owner_name,'') <> '' and s.data -> 'signer' is not null""", (ST,))
    pairs = cur.fetchall()
    same = sum(1 for o, sg in pairs if last(o) and last(o) == last(sg))
    print(f"  Form 5500 signer vs owner found elsewhere: {len(pairs):,} businesses with both; same surname {same:,}"
          f" ({100 * same / max(len(pairs), 1):.0f}%)")
    cur.execute("""select count(*) from businesses b join business_sources s on s.biz_key = b.biz_key
                   and s.source = 'form5500_people' where b.state = %s and coalesce(b.owner_name,'') = ''
                   and s.data -> 'signer' is not null""", (ST,))
    print(f"  businesses with no owner but a Form 5500 signer: {cur.fetchone()[0]:,}")
