import { unstable_cache } from "next/cache";
import { sql } from "./db";
import { INDUSTRIES, slug, type Industry } from "./industries";
import { industryMatch, notPublic, valueSql } from "./queries";
import { isLaunched } from "./states";

// Pages for "<industry> in <city>, <state>" under /<state> (/oklahoma, /texas): an industry's slug is its label, a
// city's is its name. Every query takes the state: one state's page lists only that state's businesses.
export { slug };
export const industryBySlug = (s: string) => INDUSTRIES.find((i) => slug(i.label) === s) ?? null;
export const MIN_LISTED = 5;   // fewer than this and a page has too little to show
// An industry-in-a-city page is shown to search engines (and listed in the sitemap) only with at least this many
// businesses: Dec 28, 150,000 such pages, many with 5-14 companies, read as near-empty template pages. Smaller
// ones stay for visitors (noindex).
export const INDEX_MIN_CITY = 15;

// Only a launched state's businesses (an unlaunched one's pages 404 before getting here; this is a second guard).
const listed = (state: string) => sql`state = ${isLaunched(state) ? state.toUpperCase() : ""} and not is_individual and coalesce(est_method, '') <> 'branch'`;

// Market-report figures change only with the overnight load, so each is kept a day in Vercel's data
// cache, which (unlike the page cache) survives deploys: Google crawling thousands of industry and
// city pages right after a deploy otherwise recomputes every one against the database at once.
const DAY = { revalidate: 86400 };
const daily = <A extends unknown[], R>(name: string, fn: (...a: A) => Promise<R>) => unstable_cache(fn, [`landing-st-${name}`], DAY);

export type Summary = { count: number; revenue_total: number | null; revenue_median: number | null; ebitda_median: number | null;
  value_median: number | null; multiple_median: number | null; likely_to_sell: number;
  bands: { under1: number; m1to5: number; m5to25: number; over25: number } };
export type Row = { id: string; name: string; city: string; jobs_reported: number | null; est_revenue_mid: string | null;
  est_ebitda_mid: string | null; est_method: string };

export const summary = daily("summary", async (state: string, ind: Industry, city?: string): Promise<Summary> => {
  const [s] = await sql`
    with b as (
      select est_revenue_mid, est_ebitda_mid, sell_score, ${valueSql} as value from businesses
      where ${listed(state)} and (${industryMatch(ind.naics)}) ${city ? sql`and lower(city) = ${city.toLowerCase()}` : sql``})
    select count(*)::int as count, sum(est_revenue_mid)::float8 as revenue_total,
           percentile_cont(0.5) within group (order by est_revenue_mid) as revenue_median,
           percentile_cont(0.5) within group (order by est_ebitda_mid) as ebitda_median,
           percentile_cont(0.5) within group (order by value) as value_median,
           percentile_cont(0.5) within group (order by value / nullif(est_ebitda_mid, 0)) filter (where value > 0) as multiple_median,
           count(*) filter (where sell_score >= 40)::int as likely_to_sell,
           count(*) filter (where est_revenue_mid < 1e6)::int as under1,
           count(*) filter (where est_revenue_mid >= 1e6 and est_revenue_mid < 5e6)::int as m1to5,
           count(*) filter (where est_revenue_mid >= 5e6 and est_revenue_mid < 25e6)::int as m5to25,
           count(*) filter (where est_revenue_mid >= 25e6)::int as over25
    from b`;
  return { count: s.count, revenue_total: s.revenue_total, revenue_median: s.revenue_median, ebitda_median: s.ebitda_median,
    value_median: s.value_median, multiple_median: s.multiple_median, likely_to_sell: s.likely_to_sell,
    bands: { under1: s.under1, m1to5: s.m1to5, m5to25: s.m5to25, over25: s.over25 } };
});

async function topUncached(state: string, ind: Industry, city?: string, limit = 50): Promise<Row[]> {
  return [...await sql<Row[]>`
    select id, name, city, jobs_reported, est_revenue_mid, est_ebitda_mid, est_method from businesses
    where ${listed(state)} and (${industryMatch(ind.naics)}) ${city ? sql`and lower(city) = ${city.toLowerCase()}` : sql``}
    order by est_revenue_mid desc nulls last, id limit ${limit}`];
}
export const top = daily("top", topUncached);

// The likeliest sellers and the latest deals, for the market report.
type Seller = Row & { sell_score: number; sell_signals: string[] | null };
async function sellersUncached(state: string, ind: Industry, city?: string, limit = 5): Promise<Seller[]> {
  return [...await sql<Seller[]>`
    select id, name, city, jobs_reported, est_revenue_mid, est_ebitda_mid, est_method, sell_score, sell_signals from businesses
    where ${listed(state)} and sell_score >= 40 and ${notPublic} and (${industryMatch(ind.naics)}) ${city ? sql`and lower(city) = ${city.toLowerCase()}` : sql``}
    order by sell_score desc, est_revenue_mid desc nulls last, id limit ${limit}`.catch(() => [] as Seller[])];
}
export const sellers = daily("sellers", sellersUncached);

type Deal = { id: string; name: string; city: string; buyer: string; deal_date: string | null; deal_type: string | null };
async function dealsUncached(state: string, ind: Industry, city?: string, limit = 5): Promise<Deal[]> {
  return [...await sql<Deal[]>`
    select b.id, b.name, b.city, t.buyer, t.deal_date::text, t.deal_type from transactions t join businesses b on b.biz_key = t.biz_key
    where b.state = ${state.toUpperCase()} and (${industryMatch(ind.naics)}) ${city ? sql`and lower(b.city) = ${city.toLowerCase()}` : sql``}
    order by t.deal_date desc nulls last limit ${limit}`.catch(() => [] as Deal[])];
}
export const deals = daily("deals", dealsUncached);

async function citiesUncached(state: string, ind: Industry): Promise<{ city: string; count: number }[]> {
  return [...await sql<{ city: string; count: number }[]>`
    select initcap(lower(city)) as city, count(*)::int as count from businesses
    where ${listed(state)} and (${industryMatch(ind.naics)}) and coalesce(city, '') <> ''
    group by 1 having count(*) >= ${MIN_LISTED} order by 2 desc, 1`];
}
export const cities = daily("cities", citiesUncached);

// The city as stored, from its slug ("broken-arrow" -> "Broken Arrow"), if this industry has it.
export async function cityBySlug(state: string, ind: Industry, s: string) {
  return (await cities(state, ind)).find((c) => slug(c.city) === s) ?? null;
}

// Every industry's cities with enough businesses for a page, from one grouped query (the sitemap):
// a query per industry took over a minute.
export const allIndustryCities = unstable_cache(allIndustryCitiesUncached, ["landing-st-all-cities-v2"], DAY);
async function allIndustryCitiesUncached(state: string) {
  const byCodeCity = await sql<{ naics: string; city: string; count: number }[]>`
    select coalesce(naics, '') as naics, initcap(lower(city)) as city, count(*)::int as count from businesses
    where ${listed(state)} and coalesce(city, '') <> '' group by 1, 2`;
  return INDUSTRIES.map((ind) => {
    const counts = new Map<string, number>();
    for (const r of byCodeCity) {
      if (ind.naics.some((c) => r.naics.startsWith(c) || (r.naics.length >= 4 && r.naics.length <= 5 && c.startsWith(r.naics)))) {
        counts.set(r.city, (counts.get(r.city) ?? 0) + r.count);
      }
    }
    const total = [...counts.values()].reduce((n, x) => n + x, 0);
    return { ind, total, cities: [...counts].filter(([, n]) => n >= MIN_LISTED).map(([city]) => city),
      indexCities: [...counts].filter(([, n]) => n >= INDEX_MIN_CITY).map(([city]) => city) };
  }).filter((r) => r.total >= MIN_LISTED);
}

// Industries with enough businesses for a page, and their counts (the index and sitemap). One
// grouped query, matched to industries here with the same rule as industryMatch.
// Cached for a day: the counts change only with the overnight load, and counting every listing took
// seconds (slow enough for Google's live test to give up on /oklahoma).
export const industryCounts = unstable_cache(industryCountsUncached, ["industry-counts-st"], { revalidate: 86400 });

async function industryCountsUncached(state: string) {
  const byCode = await sql<{ naics: string; count: number }[]>`
    select coalesce(naics, '') as naics, count(*)::int as count from businesses where ${listed(state)} group by 1`;
  return INDUSTRIES.map((ind) => ({
    ind,
    count: byCode.filter((r) => ind.naics.some((c) => r.naics.startsWith(c) || (r.naics.length >= 4 && r.naics.length <= 5 && c.startsWith(r.naics))))
      .reduce((n, r) => n + r.count, 0),
  })).filter((r) => r.count >= MIN_LISTED);
}

// "<State> at a glance" on the state page: headline totals, the industries with the most estimated value, and the
// largest cities with links to their industry pages (internal links for search engines, figures a reporter can
// quote). Sums of public estimates only. Cached a day like the other market figures.
export type StateGlance = {
  total: number; revenue: number; value: number;
  industries: { label: string; count: number; revenue: number; value: number }[];
  cities: { city: string; count: number; industries: string[] }[];
};
export const stateGlance = unstable_cache(stateGlanceUncached, ["state-glance-v2"], DAY);
async function stateGlanceUncached(state: string): Promise<StateGlance> {
  const byCode = await sql<{ naics: string; count: number; revenue: number; value: number }[]>`
    select coalesce(naics, '') as naics, count(*)::int as count, coalesce(sum(est_revenue_mid), 0)::float8 as revenue,
           coalesce(sum(est_value_mid), 0)::float8 as value
    from businesses where ${listed(state)} group by 1`;
  const cityRows = await sql<{ city: string; count: number }[]>`
    select initcap(lower(city)) as city, count(*)::int as count from businesses
    where ${listed(state)} and coalesce(city, '') <> '' group by 1 order by 2 desc limit 12`;
  const match = (ind: Industry, naics: string) => ind.naics.some((c) => naics.startsWith(c) || (naics.length >= 4 && naics.length <= 5 && c.startsWith(naics)));
  const industries = INDUSTRIES.map((ind) => {
    const rows = byCode.filter((r) => match(ind, r.naics));
    return { label: ind.label, count: rows.reduce((n, r) => n + r.count, 0), revenue: rows.reduce((n, r) => n + r.revenue, 0),
      value: rows.reduce((n, r) => n + r.value, 0) };
  }).filter((r) => r.count >= MIN_LISTED).sort((a, b) => b.value - a.value).slice(0, 10);
  // Each big city's industries with a page there, biggest statewide first (industries is sorted by value).
  const pages = await allIndustryCities(state);
  const order = new Map(INDUSTRIES.map((ind) => [ind.label, -(industries.find((x) => x.label === ind.label)?.value ?? 0)]));
  const cities = cityRows.map(({ city, count }) => ({
    city, count,
    industries: pages.filter((p) => p.indexCities.includes(city)).map((p) => p.ind.label)
      .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)).slice(0, 4),
  }));
  return {
    total: byCode.reduce((n, r) => n + r.count, 0), revenue: byCode.reduce((n, r) => n + r.revenue, 0),
    value: byCode.reduce((n, r) => n + r.value, 0), industries, cities,
  };
}
