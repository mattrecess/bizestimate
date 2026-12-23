import Link from "next/link";
import Footer from "@/components/Footer";
import Top100Table from "@/components/Top100Table";
import { SITE_URL } from "@/lib/site";
import { stateName, stateSlug } from "@/lib/states";
import { top100Published, topCompanies } from "@/lib/top100";

const YEAR = new Date().getFullYear();

// "<State>'s 100 most valuable private companies", for /<state>/top-100. Each is hidden from search engines
// until the admin reviews and publishes it (lib/top100.ts).
export async function top100Metadata(state: string) {
  const published = await top100Published(state);
  const name = stateName(state);
  return {
    title: `${name}'s 100 Most Valuable Private Companies (${YEAR} estimates) | SeeBITDA`,
    description: `The 100 largest privately held ${name} companies ranked by estimated business value, with estimated revenue, owners and ownership type, from public records.`,
    alternates: { canonical: `/${stateSlug(state)}/top-100` },
    // Hidden from search engines until the admin has reviewed and published the list.
    robots: published ? undefined : { index: false, follow: false },
  };
}

export async function Top100Page({ state }: { state: string }) {
  const name = stateName(state);
  const rows = await topCompanies(state);
  const published = await top100Published(state);
  const asOf = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const ld = {
    "@context": "https://schema.org", "@type": "ItemList", name: `${name}'s 100 most valuable private companies (${YEAR})`,
    itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.name, url: `${SITE_URL}/business/${r.id}` })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <main className="page landing">
        <h1>{name}&apos;s 100 most valuable private companies</h1>
        <p className="lede">The largest privately held companies in {name}, ranked by estimated business value: what each
          company might sell for, from its estimated EBITDA and the multiples buyers pay in its industry. {asOf} estimates.</p>
        <Top100Table rows={rows.map((r) => ({ id: r.id, name: r.name, city: r.city, naics: r.naics, industry: r.industry,
          owner: r.extras?.current_owner ?? r.owner_name, ownership: r.extras?.ownership ?? null,
          revenue: Number(r.est_revenue_mid), value: Number(r.est_value_mid) }))} published={published} state={state} stateName={name} />
        <div className="section">
          <h2>How this list is made</h2>
          <p>Every figure is a SeeBITDA estimate from public records, not a company&apos;s reported results: headcount from
            retirement-plan filings, PPP loan records and federal registrations, grown to today; revenue per employee and EBITDA
            margins for each industry; and sale multiples for companies of each size. The list covers independent, privately
            held companies based in {name}. It leaves out public companies, subsidiaries of public or out-of-state groups
            where we know of them, holding companies, tribal and government enterprises, hospitals, banks, cooperatives,
            mutual insurers and nonprofits. See <Link href="/methodology">how estimates work</Link>.</p>
          <p>Own or run a company on this list? You can <Link href="/correct">correct its figures</Link>, and verified figures
            replace our estimates.</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
