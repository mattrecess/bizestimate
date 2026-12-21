import { sql } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { PER_SITEMAP, urlset, xml } from "@/lib/sitemap";
import { notThinSql } from "@/lib/thin";
import { launchedB } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  if (!Number.isInteger(n) || n < 0) return new Response("Not found", { status: 404 });
  // Companies only (a branch location's page points search engines at its company's page), and no thin pages (lib/thin.ts).
  const rows = await sql`
    select b.id from businesses b where ${launchedB} and not b.is_individual and coalesce(b.est_method, '') <> 'branch' and ${notThinSql}
    order by b.id limit ${PER_SITEMAP} offset ${n * PER_SITEMAP}`;
  const fixed = n === 0 ? [SITE_URL, `${SITE_URL}/methodology`, `${SITE_URL}/terms`, `${SITE_URL}/pro`] : [];
  return xml(urlset(fixed.concat(rows.map((r) => `${SITE_URL}/business/${r.id}`))));
}
