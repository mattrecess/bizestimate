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

// Results per query, kept for a day (the data changes at most nightly). A broad word ("construction") matches
// tens of thousands of businesses across the launched states and takes ~0.5 s to rank; a repeat is instant.
// A database error throws instead of returning [], so a failure is never kept.
const search = unstable_cache(async (q: string) => {
  const f = parseFilters(new URLSearchParams({ q }));
  const rows = await sql<Row[]>`
    select id, name, city, state, owner_name, naics, industry, est_revenue_mid, est_value_mid from businesses
    where ${where(f)} and coalesce(est_method, '') <> 'branch'
    order by ${relevance(f)} est_revenue_mid desc nulls last limit 25`;
  return rows.map((r) => ({ ...r }));
}, ["search-page", LAUNCHED.join(",")], { revalidate: 86400 });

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
