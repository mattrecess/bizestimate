import Link from "next/link";
import Footer from "@/components/Footer";
import Top100Table from "@/components/Top100Table";
import { SITE_URL } from "@/lib/site";
import { top100Published, topCompanies } from "@/lib/top100";

export const dynamic = "force-dynamic";   // reads the database; the admin's review shows at once
const YEAR = new Date().getFullYear();

export async function generateMetadata() {
  const published = await top100Published();
  return {
    title: `Oklahoma's 100 Most Valuable Private Companies (${YEAR} estimates) | SeeBITDA`,
    description: `The 100 largest privately held Oklahoma companies ranked by estimated business value, with estimated revenue, owners and ownership type, from public records.`,
    alternates: { canonical: "/oklahoma/top-100" },
    // Hidden from search engines until the admin has reviewed and published the list.
    robots: published ? undefined : { index: false, follow: false },
  };
}

export default async function Top100() {
  const rows = await topCompanies();
  const published = await top100Published();
  const asOf = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const ld = {
    "@context": "https://schema.org", "@type": "ItemList", name: `Oklahoma's 100 most valuable private companies (${YEAR})`,
    itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.name, url: `${SITE_URL}/business/${r.id}` })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <main className="page landing">
        <h1>Oklahoma&apos;s 100 most valuable private companies</h1>
        <p className="lede">The largest privately held companies in Oklahoma, ranked by estimated business value: what each
          company might sell for, from its estimated EBITDA and the multiples buyers pay in its industry. {asOf} estimates.</p>
        <Top100Table rows={rows.map((r) => ({ id: r.id, name: r.name, city: r.city, naics: r.naics, industry: r.industry,
          owner: r.extras?.current_owner ?? r.owner_name, ownership: r.extras?.ownership ?? null,
          revenue: Number(r.est_revenue_mid), value: Number(r.est_value_mid) }))} published={published} />
        <div className="section">
          <h2>How this list is made</h2>
          <p>Every figure is a SeeBITDA estimate from public records, not a company&apos;s reported results: headcount from
            retirement-plan filings, PPP loan records and federal registrations, grown to today; revenue per employee and EBITDA
            margins for each industry; and sale multiples for companies of each size. The list covers independent, privately
            held companies based in Oklahoma. It leaves out public companies, subsidiaries of public or out-of-state groups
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
