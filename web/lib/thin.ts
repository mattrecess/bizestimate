// Thin business pages: map-only listings estimated purely from industry averages, with no owner and no record
// specific to the company. About 48,000 of them in Dec 2026, near-identical pages that looked to Google like
// scaled low-quality content (search impressions collapsed on Nov 11). They stay on the site and the map, but
// are kept out of search engines (noindex, and out of the sitemap) until something real about the company is
// found: an owner, its website's description, a founding year, a federal registration, an SBA loan, a contract.
import { sql } from "./db";

export const SPECIFIC_SOURCES = ["website_offering", "website_profile", "founded", "fmcsa", "sba_loans", "contracts"];

export function isThin(b: { est_method?: string | null; owner_name?: string | null; sources?: { source: string }[] }) {
  return b.est_method === "industry_average" && !b.owner_name && !(b.sources ?? []).some((s) => SPECIFIC_SOURCES.includes(s.source));
}

// The same test in SQL, for the businesses table (alias b).
export const notThinSql = sql`not (coalesce(b.est_method, '') = 'industry_average' and coalesce(b.owner_name, '') = ''
  and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ${sql(SPECIFIC_SOURCES)}))`;
