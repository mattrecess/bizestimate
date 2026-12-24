import { unstable_cache } from "next/cache";
import { sql } from "./db";
import { INDUSTRIES } from "./industries";
import { notPublic } from "./queries";
import { LAUNCHED } from "./states";

export type IndustryMultiple = {
  label: string; count: number; ebitda_median: number | null; multiple_median: number | null;
  small: number | null; mid: number | null; large: number | null;   // median multiple by EBITDA band
};

// Median estimated value ÷ EBITDA per everyday industry, across every launched state's private companies, overall and
// by size (EBITDA under $500K, $500K–$2M, $2M+). One grouped query: each business's NAICS prefixes are joined to the
// industries' codes (a hash join), so it reads the table once. Kept a day: it changes only with the overnight load.
export const industryMultiples = unstable_cache(async (): Promise<IndustryMultiple[]> => {
  const labels = INDUSTRIES.flatMap((i) => i.naics.map(() => i.label));
  const codes = INDUSTRIES.flatMap((i) => i.naics);
  const rows = await sql<IndustryMultiple[]>`
    with p as (select * from unnest(${labels}::text[], ${codes}::text[]) as p(label, code)),
    b as (
      select distinct on (p.label, x.id) p.label, x.e, x.v from (
        select id, est_ebitda_mid::float8 as e, est_value_mid::float8 as v, naics from businesses
        where state in ${sql(LAUNCHED)} and not is_individual and coalesce(est_method, '') <> 'branch'
          and not is_nonprofit and coalesce(naics, '') <> '' and ${notPublic}
      ) x
      cross join lateral unnest(array[left(x.naics, 2), left(x.naics, 3), left(x.naics, 4), left(x.naics, 5), left(x.naics, 6)]) as pre(code)
      join p on p.code = pre.code)
    select label, count(*)::int as count,
           percentile_cont(0.5) within group (order by e) as ebitda_median,
           percentile_cont(0.5) within group (order by v / e) filter (where v > 0 and e > 0) as multiple_median,
           percentile_cont(0.5) within group (order by v / e) filter (where v > 0 and e > 0 and e < 5e5) as small,
           percentile_cont(0.5) within group (order by v / e) filter (where v > 0 and e >= 5e5 and e < 2e6) as mid,
           percentile_cont(0.5) within group (order by v / e) filter (where v > 0 and e >= 2e6) as large
    from b group by label`;
  return rows.map((r) => ({ ...r, count: Number(r.count), ebitda_median: r.ebitda_median === null ? null : Number(r.ebitda_median),
    multiple_median: r.multiple_median === null ? null : Number(r.multiple_median), small: r.small === null ? null : Number(r.small),
    mid: r.mid === null ? null : Number(r.mid), large: r.large === null ? null : Number(r.large) }));
}, ["industry-multiples"], { revalidate: 86400 });
