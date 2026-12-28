import { unstable_cache } from "next/cache";
import { sql } from "./db";
import { industryLabel } from "./industries";
import { launchedB, notPublic } from "./queries";

// The SeeBITDA Private Business Index (/research): the private economy in figures reporters can quote, refreshed daily
// from the overnight data. Like Zillow Research's home value index, it is the page meant to be cited and linked.

export type Index = {
  asOf: string;
  total: { count: number; revenue: number; value: number; likely: number };
  states: { state: string; count: number; revenue: number; value: number; likely: number; median_multiple: number | null }[];
  industries: { label: string; count: number; revenue: number; value: number }[];
  deals: { month: string; count: number }[];
};

const base = sql`${launchedB} and not b.is_individual and not b.is_nonprofit and coalesce(b.est_method, '') <> 'branch' and ${notPublic}`;

async function indexUncached(): Promise<Index> {
  const [states, naics, deals] = await Promise.all([
    sql<Index["states"]>`
      select b.state, count(*)::int as count, coalesce(sum(b.est_revenue_mid), 0)::float8 as revenue,
             coalesce(sum(b.est_value_mid), 0)::float8 as value, count(*) filter (where b.sell_score >= 40)::int as likely,
             (percentile_cont(0.5) within group (order by b.est_value_mid / nullif(b.est_ebitda_mid, 0))
               filter (where b.est_ebitda_mid > 0 and b.est_value_mid > 0))::float8 as median_multiple
      from businesses b where ${base} group by 1 order by 2 desc`,
    sql<{ naics: string; count: number; revenue: number; value: number }[]>`
      select b.naics, count(*)::int as count, coalesce(sum(b.est_revenue_mid), 0)::float8 as revenue, coalesce(sum(b.est_value_mid), 0)::float8 as value
      from businesses b where ${base} and b.naics is not null group by 1`,
    sql<Index["deals"]>`
      select to_char(date_trunc('month', t.deal_date), 'YYYY-MM') as month, count(*)::int as count
      from transactions t where t.is_public and t.deal_date >= date_trunc('month', now()) - interval '12 months'
      group by 1 order by 1`.catch(() => [] as Index["deals"]),
  ]);
  const ind = new Map<string, { count: number; revenue: number; value: number }>();
  for (const r of naics) {
    const l = industryLabel(r.naics);
    if (!l) continue;
    const x = ind.get(l) ?? { count: 0, revenue: 0, value: 0 };
    x.count += r.count; x.revenue += r.revenue; x.value += r.value;
    ind.set(l, x);
  }
  const total = states.reduce((t, s) => ({ count: t.count + s.count, revenue: t.revenue + s.revenue, value: t.value + s.value,
    likely: t.likely + s.likely }), { count: 0, revenue: 0, value: 0, likely: 0 });
  return {
    asOf: new Date().toISOString().slice(0, 10), total, states,
    industries: [...ind].map(([label, x]) => ({ label, ...x })).sort((a, b) => b.value - a.value).slice(0, 25),
    deals,
  };
}

export const privateBusinessIndex = unstable_cache(indexUncached, ["research-index-v1"], { revalidate: 86400 });
