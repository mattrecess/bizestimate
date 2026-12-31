"""Same-name company pages, for search engines (Dec 31 audit: 11,979 indexable pages shared a name and city).

page_twins rows:
  title_street = true  -> several indexable companies share this name in this city at different addresses: the page
                          title adds the street so the titles differ.
  twin_of = <id>       -> the same company listed twice (same name, city and street address): the page with less
                          data points search engines at its twin (canonical) and leaves the sitemap (indexable false).
Run after etl/indexable.py; indexable.py leaves twins out. Counts only in the output."""
import time

import psycopg

from load import database_url

RECORD = ["website_offering", "website_profile", "founded", "fmcsa", "sba_loans", "contracts", "form5500_people", "sba",
          "irs990", "benefits_insurance", "fdic", "ncua", "sec", "state_filing"]

SQL = """
create table if not exists page_twins (id bigint primary key, title_street boolean not null default false, twin_of bigint);
create temp table cand on commit drop as
  select b.id, lower(b.name) n, lower(coalesce(b.city, '')) c, b.state s,
         lower(regexp_replace(coalesce(b.address, ''), '[^a-zA-Z0-9]', '', 'g')) a,
         (coalesce(b.owner_name, '') <> '')::int * 4 + (coalesce(b.website, '') <> '')::int * 2
           + (coalesce(b.phone, '') <> '' or coalesce(b.site_phone, '') <> '')::int
           + (select count(distinct x.source) from business_sources x where x.biz_key = b.biz_key and x.source = any(%(record)s)) as score,
         coalesce(b.est_revenue_mid, 0) rev
  from businesses b
  where (b.indexable or b.id in (select id from page_twins where twin_of is not null))
    and (lower(b.name), lower(coalesce(b.city, '')), b.state) in (
      select lower(name), lower(coalesce(city, '')), state from businesses
      where indexable or id in (select id from page_twins where twin_of is not null)
      group by 1, 2, 3 having count(*) > 1);
create temp table ranked on commit drop as
  select id, n, c, s, a,
         first_value(id) over (partition by n, c, s, a order by score desc, rev desc, id) keeper,
         count(*) over (partition by n, c, s, a) same_addr
  from cand q;
"""


def main():
    t = time.time()
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("set statement_timeout = '30min'")
        for stmt in [x.strip() for x in SQL.split(";") if x.strip()]:
            cur.execute(stmt, dict(record=RECORD) if "%(record)s" in stmt else None)
        # count(distinct) isn't allowed as a window function: number of addresses per name+city, separately.
        cur.execute("""create temp table addrs on commit drop as
                       select n, c, s, count(distinct a) k from cand group by 1, 2, 3""")
        cur.execute("""create temp table result on commit drop as
                       select r.id,
                              (x.k > 1) as title_street,
                              case when r.same_addr > 1 and r.a <> '' and r.id <> r.keeper then r.keeper end as twin_of
                       from ranked r join addrs x using (n, c, s)""")
        old = cur.execute("select array_agg(id) from page_twins where twin_of is not null").fetchone()[0] or []
        cur.execute("delete from page_twins")
        cur.execute("insert into page_twins select id, title_street, twin_of from result where title_street or twin_of is not null")
        cur.execute("update businesses set indexable = false where indexable and id in (select id from page_twins where twin_of is not null)")
        hidden = cur.rowcount
        # Pages that were twins before but aren't now get their indexable flag back from etl/indexable.py's next run.
        cur.execute("select count(*) filter (where title_street), count(*) filter (where twin_of is not null) from page_twins")
        ts, tw = cur.fetchone()
        conn.commit()
    print(f"twins: {ts:,} pages get the street in their title; {tw:,} duplicate pages point at their twin "
          f"({hidden:,} newly left out of the sitemap; {len(old):,} twins before); {time.time() - t:.0f} s", flush=True)


if __name__ == "__main__":
    main()
