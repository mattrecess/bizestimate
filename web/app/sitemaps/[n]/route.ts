import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { PER_SITEMAP, urlset, xml } from "@/lib/sitemap";
import { LAUNCHED } from "@/lib/states";

export const dynamic = "force-dynamic";

// Companies whose pages search engines should see: businesses.indexable, set nightly by etl/indexable.py with the
// lib/thin.ts test (no persons, branch locations or thin pages). Re-testing millions of rows here took up to 84 s.
const block = unstable_cache(async (n: number) => {
  const rows = await sql<{ id: string }[]>`
    select id from businesses where indexable order by id limit ${PER_SITEMAP} offset ${n * PER_SITEMAP}`;
  return rows.map((r) => String(r.id));
}, ["sitemap-block", "indexable-v1", LAUNCHED.join(",")], { revalidate: 86400 });

export async function GET(_: Request, { params }: { params: Promise<{ n: string }> }) {
  const n = Number((await params).n);
  if (!Number.isInteger(n) || n < 0 || n > 1000) return new Response("Not found", { status: 404 });
  const rows = (await block(n)).map((id) => ({ id }));
  const fixed = n === 0 ? [SITE_URL, `${SITE_URL}/methodology`, `${SITE_URL}/terms`, `${SITE_URL}/pro`] : [];
  return xml(urlset(fixed.concat(rows.map((r) => `${SITE_URL}/business/${r.id}`))));
}
