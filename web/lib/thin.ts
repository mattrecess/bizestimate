// Thin business pages: map-only listings estimated purely from industry averages, with no owner and no record
// specific to the company. About 48,000 of them in Dec 2026, near-identical pages that looked to Google like
// scaled low-quality content (search impressions collapsed on Nov 11). They stay on the site and the map, but
// are kept out of search engines (noindex, and out of the sitemap) until something real about the company is
// found: an owner, its website's description, a founding year, a federal registration, an SBA loan, a contract.
import { sql } from "./db";

export const SPECIFIC_SOURCES = ["website_offering", "website_profile", "founded", "fmcsa", "sba_loans", "contracts"];

// Dec 28 (all 50 states): 2.5M of 5.1M company pages had nothing beyond the PPP-loan estimate: no owner, website,
// phone or other public record. The same kind of near-identical page, at 50 times the Nov 11 scale. A small company
// (under $5M estimated revenue) with none of those stays on the site and the map but out of search engines until
// one turns up; larger companies and those with any real fact stay indexed.
export const RECORD_SOURCES = [...SPECIFIC_SOURCES, "form5500_people", "sba", "irs990", "benefits_insurance", "fdic", "ncua", "sec",
  "state_filing"];   // its state registration (year and officers, shown under Public records)
const BIG_REVENUE = 5_000_000;

type ThinInput = { est_method?: string | null; owner_name?: string | null; website?: string | null; phone?: string | null;
  site_phone?: string | null; est_revenue_mid?: string | number | null; sources?: { source: string }[] };
export function isThin(b: ThinInput) {
  const has = (list: string[]) => (b.sources ?? []).some((s) => list.includes(s.source));
  if (b.owner_name) return false;
  if (b.est_method === "industry_average" && !has(SPECIFIC_SOURCES)) return true;
  const facts = !!b.website || !!b.phone || !!b.site_phone || has(RECORD_SOURCES);
  return !facts && Number(b.est_revenue_mid ?? 0) < BIG_REVENUE;
}

// The same test in SQL, for the businesses table (alias b).
export const notThinSql = sql`(coalesce(b.owner_name, '') <> '' or (
  not (coalesce(b.est_method, '') = 'industry_average'
       and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ${sql(SPECIFIC_SOURCES)}))
  and (coalesce(b.website, '') <> '' or coalesce(b.phone, '') <> '' or coalesce(b.site_phone, '') <> ''
       or coalesce(b.est_revenue_mid, 0) >= ${BIG_REVENUE}
       or exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ${sql(RECORD_SOURCES)}))))`;
