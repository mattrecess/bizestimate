import { unstable_cache } from "next/cache";
import { capped, sql } from "./db";
import { INDUSTRIES, slug } from "./industries";
import { industryMultiples } from "./multiples-page";
import { industryMatch, notPublic } from "./queries";

// Figures for the "What is a [industry] business worth?" pages (app/value-my-business/[industry]): one industry's
// private companies nationwide. Kept a day per industry: they change only with the overnight load.
export type IndustryProfile = {
  count: number; rev_p25: number | null; rev_median: number | null; rev_p75: number | null; margin: number | null;
  r1: number; r5: number; r25: number; sellers: number;
  states: { state: string; count: number }[]; cities: { city: string; state: string; count: number }[];
};

const LIMIT = 30_000;   // ms per query; a cold page gives up rather than holding a connection

export const industryBySlugAll = (s: string) => INDUSTRIES.find((i) => slug(i.label) === s) ?? null;

export const industryProfile = unstable_cache(async (label: string): Promise<IndustryProfile | null> => {
  const ind = INDUSTRIES.find((i) => i.label === label);
  if (!ind) return null;
  const where = sql`not is_individual and coalesce(est_method, '') <> 'branch' and (${industryMatch(ind.naics)}) and ${notPublic}`;
  const [main, states, cities] = await Promise.all([
    capped<Record<string, string | number | null>>(LIMIT, (q) => q<Record<string, string | number | null>[]>`
      select count(*)::int as count,
             percentile_cont(0.25) within group (order by est_revenue_mid) filter (where est_revenue_mid > 0) as rev_p25,
             percentile_cont(0.5) within group (order by est_revenue_mid) filter (where est_revenue_mid > 0) as rev_median,
             percentile_cont(0.75) within group (order by est_revenue_mid) filter (where est_revenue_mid > 0) as rev_p75,
             percentile_cont(0.5) within group (order by est_ebitda_mid / est_revenue_mid)
               filter (where est_revenue_mid > 0 and est_ebitda_mid > 0) as margin,
             count(*) filter (where est_revenue_mid >= 1e6)::int as r1,
             count(*) filter (where est_revenue_mid >= 5e6)::int as r5,
             count(*) filter (where est_revenue_mid >= 25e6)::int as r25,
             count(*) filter (where sell_score >= 40)::int as sellers
      from businesses where ${where}`, []),
    capped(LIMIT, (q) => q<{ state: string; count: number }[]>`
      select state, count(*)::int as count from businesses where ${where} and state is not null
      group by 1 order by 2 desc limit 10`, []),
    capped(LIMIT, (q) => q<{ city: string; state: string; count: number }[]>`
      select initcap(lower(city)) as city, state, count(*)::int as count from businesses where ${where} and coalesce(city, '') <> ''
      group by 1, 2 order by 3 desc limit 10`, []),
  ]);
  const m = main[0];
  if (!m) return null;
  const num = (v: string | number | null) => (v === null ? null : Number(v));
  return {
    count: Number(m.count), rev_p25: num(m.rev_p25), rev_median: num(m.rev_median), rev_p75: num(m.rev_p75), margin: num(m.margin),
    r1: Number(m.r1), r5: Number(m.r5), r25: Number(m.r25), sellers: Number(m.sellers),
    states: states.map((s) => ({ ...s, count: Number(s.count) })), cities: cities.map((c) => ({ ...c, count: Number(c.count) })),
  };
}, ["industry-value-v1"], { revalidate: 86400 });

// What tends to move value up or down, by sector (first two NAICS digits). Short, so each page is mostly its own data.
export function valueDrivers(naics: string): string[] {
  const s = naics.slice(0, 2);
  if (s === "23") return [
    "Recurring service and maintenance work is valued well above one-off projects or new construction.",
    "A licensed manager or foreman who can run jobs without the owner protects the price.",
    "Buyers look hard at backlog, customer concentration with general contractors, and the age of trucks and equipment.",
  ];
  if (s === "54") return [
    "Client relationships are the asset, so value depends on how many clients will stay once the owner steps back.",
    "Recurring retainers and long client tenure lift value; work tied to one person's name lowers it.",
    "Many practice sales include a seller transition of one to two years and part of the price paid over time.",
  ];
  if (s === "62") return [
    "Payer mix matters: private pay and commercial insurance are valued above heavy Medicaid exposure.",
    "Licensed staff who stay after the sale, and the owner's own share of the work, drive the price.",
    "Regulatory history, licenses and certifications are checked closely in due diligence.",
  ];
  if (s === "44" || s === "45") return [
    "Location and lease terms (years left, rent against sales) are central to a retail sale.",
    "Inventory is usually valued separately, at cost, on top of the price for the business.",
    "Steady or growing same-store sales, and an online channel, support a higher multiple.",
  ];
  if (s === "72") return [
    "Restaurants and hotels are usually priced on owner earnings (SDE) at the small end, often 1.5–3x.",
    "The lease, location and how much depends on the owner or chef matter as much as the numbers.",
    "Clean books and steady sales over three years are the biggest price support.",
  ];
  if (s === "48" || s === "49") return [
    "Contracted, recurring lanes or customers are valued above spot work.",
    "Fleet age and condition, safety scores and driver retention are checked closely.",
    "Customer concentration is a common discount: one shipper above 20–30% of revenue worries buyers.",
  ];
  if (s === "31" || s === "32" || s === "33") return [
    "Proprietary products, certifications and long customer relationships lift value.",
    "Equipment condition and capacity to grow without big new spending matter to buyers.",
    "Customer concentration and dependence on one large account are the most common discounts.",
  ];
  if (s === "42") return [
    "Exclusive or long-standing supplier and manufacturer relationships are a key asset; check they transfer with a sale.",
    "Gross margin stability and a broad customer base support the multiple.",
    "Working capital (inventory and receivables) is a large part of the deal and is negotiated separately.",
  ];
  if (s === "52") return [
    "Recurring commissions and renewals from a long-tenured book of clients drive value.",
    "Carrier or custodian relationships, and whether they transfer, are checked closely.",
    "Books are often sold for a multiple of recurring revenue rather than EBITDA.",
  ];
  return [
    "Recurring or contracted revenue is valued above one-off work.",
    "A business that runs without the owner, with a manager in place, earns a higher multiple.",
    "Customer concentration, declining sales and messy books are the most common reasons for a lower price.",
  ];
}

// Industries with a value page: enough private companies (and a multiple) to show figures of their own.
export const MIN_COMPANIES = 1000;
export async function valueIndustries() {
  const rows = await industryMultiples().catch(() => []);
  const ok = new Set(rows.filter((r) => r.count >= MIN_COMPANIES && r.multiple_median).map((r) => r.label));
  return INDUSTRIES.filter((i) => ok.has(i.label));
}
