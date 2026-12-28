import { unstable_cache } from "next/cache";
import { sql } from "./db";
import { industryLabel, slug } from "./industries";
import { notPublic } from "./queries";
import { isLaunched } from "./states";

// County hub pages (/<state>/county/<county>): every county with enough private companies, its totals, top industries,
// largest companies and towns. Like Zillow's state > county > city > home ladder, they put every company within a few
// links of the state page. One grouped query per state per day feeds all its county pages (a query per county page
// would scan the state's rows each time Google crawls one).

export const MIN_COUNTY = 50;   // fewer companies than this: no page (too little to show)

export type County = {
  county: string; label: string; slug: string; count: number; revenue: number; value: number; likely: number;
  industries: { label: string; count: number; value: number }[];
  cities: { city: string; count: number }[];
  top: { id: string; name: string; city: string; industry: string | null; est_revenue_mid: number; est_value_mid: number | null }[];
};

export const countyLabel = (c: string) => (/\b(county|parish|borough|city|census area|municipality)\b/i.test(c) ? c : `${c} County`);

const listed = (state: string) => sql`b.state = ${isLaunched(state) ? state.toUpperCase() : ""} and not b.is_individual
  and coalesce(b.est_method, '') <> 'branch' and coalesce(b.county, '') <> '' and ${notPublic}`;

async function countiesUncached(state: string): Promise<County[]> {
  const totals = await sql<{ county: string; n: number; revenue: number; value: number; likely: number }[]>`
    select b.county, count(*)::int as n, coalesce(sum(b.est_revenue_mid), 0)::float8 as revenue,
           coalesce(sum(b.est_value_mid), 0)::float8 as value, count(*) filter (where b.sell_score >= 40)::int as likely
    from businesses b where ${listed(state)} group by 1 having count(*) >= ${MIN_COUNTY}`;
  const keep = new Set(totals.map((t) => t.county));
  const [naics, cities, top] = await Promise.all([
    sql<{ county: string; naics: string; n: number; value: number }[]>`
      select b.county, b.naics, count(*)::int as n, coalesce(sum(b.est_value_mid), 0)::float8 as value
      from businesses b where ${listed(state)} and b.naics is not null group by 1, 2`,
    sql<{ county: string; city: string; n: number }[]>`
      select b.county, b.city, count(*)::int as n from businesses b where ${listed(state)} and coalesce(b.city, '') <> ''
      group by 1, 2`,
    sql<{ county: string; id: string; name: string; city: string; naics: string | null; est_revenue_mid: number; est_value_mid: number | null }[]>`
      select county, id, name, city, naics, est_revenue_mid, est_value_mid from (
        select b.county, b.id, b.name, b.city, b.naics, b.est_revenue_mid::float8 as est_revenue_mid, b.est_value_mid::float8 as est_value_mid,
               row_number() over (partition by b.county order by b.est_revenue_mid desc nulls last) as r
        from businesses b where ${listed(state)} and not b.is_nonprofit) t where r <= 15`,
  ]);
  const byCounty = new Map<string, County>();
  for (const t of totals) {
    byCounty.set(t.county, { county: t.county, label: countyLabel(t.county), slug: slug(countyLabel(t.county)), count: t.n, revenue: t.revenue,
      value: t.value, likely: t.likely, industries: [], cities: [], top: [] });
  }
  const inds = new Map<string, Map<string, { count: number; value: number }>>();
  for (const r of naics) {
    if (!keep.has(r.county)) continue;
    const l = industryLabel(r.naics);
    if (!l) continue;
    const m = inds.get(r.county) ?? new Map();
    const x = m.get(l) ?? { count: 0, value: 0 };
    x.count += r.n; x.value += r.value;
    m.set(l, x); inds.set(r.county, m);
  }
  for (const [c, m] of inds) {
    byCounty.get(c)!.industries = [...m].map(([l, x]) => ({ label: l, ...x })).sort((a, b) => b.value - a.value).slice(0, 10);
  }
  for (const r of cities) byCounty.get(r.county)?.cities.push({ city: r.city, count: r.n });
  for (const c of byCounty.values()) c.cities = c.cities.sort((a, b) => b.count - a.count).slice(0, 20);
  for (const r of top) byCounty.get(r.county)?.top.push({ ...r, industry: industryLabel(r.naics) });
  return [...byCounty.values()].sort((a, b) => b.count - a.count);
}

export const counties = unstable_cache(countiesUncached, ["counties-v1"], { revalidate: 86400 });
export const countyBySlug = async (state: string, s: string) => (await counties(state)).find((c) => c.slug === s) ?? null;
