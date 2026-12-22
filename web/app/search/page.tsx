import Link from "next/link";
import { unstable_cache } from "next/cache";
import Footer from "@/components/Footer";
import { sql } from "@/lib/db";
import { money } from "@/lib/format";
import { industryLabel } from "@/lib/industries";
import { parseFilters, relevance, where } from "@/lib/queries";
import { displayName } from "@/lib/seo";
import { COVERAGE, LAUNCHED } from "@/lib/states";

// A plain search page that works without JavaScript: /search?q=minick+materials. The map's search box needs a
// browser; this lets AI assistants and other tools that read pages (and people on slow connections) find a
// company's page by name. Results aren't indexed themselves (the business pages are), but their links are followed.
export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  return {
    title: q ? `"${q}": ${COVERAGE} business search | SeeBITDA` : `Search ${COVERAGE} businesses | SeeBITDA`,
    description: `Find any ${COVERAGE} private business by name: its owner, estimated revenue, EBITDA and value.`,
    robots: { index: false, follow: true },
  };
}

type Row = { id: string; name: string; city: string | null; state: string | null; owner_name: string | null; naics: string | null; industry: string | null;
  est_revenue_mid: string | null; est_value_mid: string | null };

// Results per query, kept for a day (the data changes at most nightly); a repeat is instant.
// A broad word ("construction", "services") matches tens of thousands of businesses, and ranking every one by
// name closeness took 0.9-1.7 s. Since every match contains the word, the top 25 come from the highest-revenue
// matches, so for a broad query only the 300 biggest are ranked (read off the revenue index: ~0.1 s). Narrower
// queries rank every match as before: walking the revenue index for rare matches would be slow.
// tools/search_cap_compare.py: same top 25 for broad words. A database error throws, so a failure is never kept.
const BROAD = 1000;
const search = unstable_cache(async (q: string) => {
  const f = parseFilters(new URLSearchParams({ q }));
  const cols = sql`id, name, city, state, owner_name, naics, industry, est_revenue_mid, est_value_mid`;
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from (select 1 from businesses
    where search @@ websearch_to_tsquery('simple', ${q}) limit ${BROAD}) t`;
  const rows = n >= BROAD
    ? await sql<Row[]>`
        with c as materialized (select ${cols}, name_norm from businesses
          where ${where(f)} and coalesce(est_method, '') <> 'branch' order by est_revenue_mid desc nulls last limit 300)
        select ${cols} from c order by ${relevance(f)} est_revenue_mid desc nulls last limit 25`
    : await ranked(f, false);
  // Exact matches first. Misspelled names are looked up only when fewer than 25 businesses have the query's
  // words: a misspelling match lacks one of them, so it could never outrank a full 25 (smith construction 2-3 s).
  const out = rows.length >= 25 ? rows : await ranked(f, true);
  return out.map((r) => ({ ...r }));
}, ["search-page-3", LAUNCHED.join(",")], { revalidate: 86400 });

function ranked(f: ReturnType<typeof parseFilters>, fuzzy: boolean) {
  return sql<Row[]>`
    select id, name, city, state, owner_name, naics, industry, est_revenue_mid, est_value_mid from businesses
    where ${where(f, { fuzzy })} and coalesce(est_method, '') <> 'branch'
    order by ${relevance(f)} est_revenue_mid desc nulls last limit 25`;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  let rows: Row[] = [];
  if (q.length >= 2) {
    rows = await search(q.toLowerCase().replace(/\s+/g, " ")).catch(() => [] as Row[]);
  }
  return (
    <>
      <main className="page">
        <h1>Search {COVERAGE} businesses</h1>
        <form action="/search" method="get" className="search-plain">
          <input name="q" defaultValue={q} placeholder="Business name, e.g. Minick Materials" aria-label="Business name" />
          <button className="btn primary" type="submit">Search</button>
        </form>
        {q.length >= 2 && (rows.length ? (
          <ol className="search-plain-results">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/business/${r.id}`}><b>{displayName(r.name)}</b></Link>
                <div>{[r.city ? `${r.city}, ${r.state || "OK"}` : null, industryLabel(r.naics) ?? r.industry].filter(Boolean).join(" · ")}</div>
                <div className="muted">
                  {r.owner_name ? `Owner: ${r.owner_name} · ` : ""}
                  {r.est_revenue_mid ? `Estimated revenue ${money(r.est_revenue_mid)}` : ""}
                  {r.est_value_mid ? ` · estimated value ${money(r.est_value_mid)}` : ""}
                </div>
              </li>
            ))}
          </ol>
        ) : <p>No {COVERAGE} businesses found for &ldquo;{q}&rdquo;.</p>)}
        <p className="disclaimer">Figures are SeeBITDA estimates from public records unless a business page says they are reported.
          See <Link href="/methodology">how estimates work</Link>.</p>
      </main>
      <Footer />
    </>
  );
}
