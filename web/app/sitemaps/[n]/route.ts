import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { PER_SITEMAP, urlset, xml } from "@/lib/sitemap";
import { notThinSql } from "@/lib/thin";
import { launchedB } from "@/lib/queries";
import { LAUNCHED } from "@/lib/states";

export const dynamic = "force-dynamic";

// Companies only (a branch location's page points search engines at its company's page), and no thin pages
// (lib/thin.ts). Kept for a day: the data changes at most nightly, and a cold read of a late block took seconds.
const block = unstable_cache(async (n: number) => {
  const rows = await sql<{ id: string }[]>`
    select b.id from businesses b where ${launchedB} and not b.is_individual and coalesce(b.est_method, '') <> 'branch' and ${notThinSql}
    order by b.id limit ${PER_SITEMAP} offset ${n * PER_SITEMAP}`;
  return rows.map((r) => String(r.id));
}, ["sitemap-block", "thin-v3", LAUNCHED.join(",")], { revalidate: 86400 });

export async function GET(_: Request, { params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  if (!Number.isInteger(n) || n < 0 || n > 1000) return new Response("Not found", { status: 404 });
  const rows = (await block(n)).map((id) => ({ id }));
  const fixed = n === 0 ? [SITE_URL, `${SITE_URL}/methodology`, `${SITE_URL}/terms`, `${SITE_URL}/pro`] : [];
  return xml(urlset(fixed.concat(rows.map((r) => `${SITE_URL}/business/${r.id}`))));
}
