import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { PER_SITEMAP, xml } from "@/lib/sitemap";
import { notThinSql } from "@/lib/thin";
import { launchedB } from "@/lib/queries";
import { LAUNCHED } from "@/lib/states";

export const dynamic = "force-dynamic";

// Sitemap index: one child sitemap per PER_SITEMAP company pages, in id order. (Ids are sparse, so blocks of
// ids left most child sitemaps empty: 199 of 242 in Dec 2026.)
// Counting every indexable company takes seconds once the data is out of memory (28 s on a cold start after
// Texas launched); the data changes at most nightly, so the count is kept for a day.
const indexable = unstable_cache(async () => {
  const [{ n }] = await sql`select count(*)::int as n from businesses b where ${launchedB} and not b.is_individual and coalesce(b.est_method, '') <> 'branch' and ${notThinSql}`;
  return n as number;
}, ["sitemap-count", "thin-v2", LAUNCHED.join(",")], { revalidate: 86400 });   // bump "thin-v2" when lib/thin.ts changes

export async function GET() {
  const n = await indexable();
  const count = Math.max(1, Math.ceil(n / PER_SITEMAP));
  const items = Array.from({ length: count }, (_, n) => `<sitemap><loc>${SITE_URL}/sitemaps/${n}</loc></sitemap>`);
  items.push(`<sitemap><loc>${SITE_URL}/sitemaps/pages</loc></sitemap>`);
  return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items.join("")}</sitemapindex>`);
}
