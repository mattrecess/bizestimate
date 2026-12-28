import Link from "next/link";
import Footer from "@/components/Footer";
import { money } from "@/lib/format";
import { privateBusinessIndex } from "@/lib/research";
import { SITE_URL } from "@/lib/site";
import { stateName, stateSlug } from "@/lib/states";

export const dynamic = "force-dynamic";   // figures cached a day (lib/research.ts); not built at deploy
export const maxDuration = 60;

const big = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)} trillion` : n >= 1e9 ? `$${(n / 1e9).toFixed(1)} billion` : money(n));
const monthName = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });

export async function generateMetadata() {
  const ix = await privateBusinessIndex();
  return {
    title: `SeeBITDA Private Business Index, ${monthName(ix.asOf)}: the US private economy in figures | SeeBITDA`,
    description: `${ix.total.count.toLocaleString()} US private companies with about ${big(ix.total.revenue)} in combined estimated revenue and ` +
      `${big(ix.total.value)} in estimated value, by state and industry. Updated ${monthName(ix.asOf)}.`,
    alternates: { canonical: "/research" },
  };
}

export default async function Research() {
  const ix = await privateBusinessIndex();
  const ld = {
    "@context": "https://schema.org", "@type": "Dataset", name: "SeeBITDA Private Business Index",
    description: "Estimated revenue, EBITDA value and sale signals for US private companies, by state and industry, from public records.",
    url: `${SITE_URL}/research`, dateModified: ix.asOf, creator: { "@type": "Organization", name: "SeeBITDA", url: SITE_URL },
    spatialCoverage: "United States", license: `${SITE_URL}/terms`,
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <main className="page">
        <h1>SeeBITDA Private Business Index</h1>
        <p className="muted">{monthName(ix.asOf)} · updated {new Date(ix.asOf + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
        <p>The US private economy in figures: <b>{ix.total.count.toLocaleString()}</b> private companies with estimates, about{" "}
          <b>{big(ix.total.revenue)}</b> in combined yearly revenue and <b>{big(ix.total.value)}</b> in estimated value.{" "}
          <b>{ix.total.likely.toLocaleString()}</b> show signs they may sell soon. Public companies, nonprofits and individuals are left out.
          Figures are SeeBITDA estimates from public records (PPP and SBA loans, retirement-plan filings, DOT fleets, state business
          registrations); see the <Link href="/methodology">methodology</Link>. Journalists may quote these figures with a link to this page.</p>

        <div className="section">
          <h2>By state</h2>
          <div className="table-wrap"><table>
            <thead><tr><th>State</th><th className="num">Companies</th><th className="num">Est. revenue</th><th className="num hide-sm">Est. value</th>
              <th className="num hide-sm">Median EBITDA multiple</th><th className="num">Likely to sell</th></tr></thead>
            <tbody>{ix.states.map((s) => (
              <tr key={s.state}><td><Link href={`/${stateSlug(s.state)}`}>{stateName(s.state)}</Link></td><td className="num">{s.count.toLocaleString()}</td>
                <td className="num">{big(s.revenue)}</td><td className="num hide-sm">{big(s.value)}</td>
                <td className="num hide-sm">{s.median_multiple ? `${s.median_multiple.toFixed(1)}×` : "—"}</td>
                <td className="num">{s.likely.toLocaleString()}</td></tr>))}
            </tbody>
          </table></div>
        </div>

        <div className="section">
          <h2>Most valuable private industries</h2>
          <div className="table-wrap ref-table"><table>
            <thead><tr><th>Industry</th><th className="num">Companies</th><th className="num">Est. revenue</th><th className="num">Est. value</th></tr></thead>
            <tbody>{ix.industries.map((i) => (
              <tr key={i.label}><td>{i.label}</td><td className="num">{i.count.toLocaleString()}</td><td className="num">{big(i.revenue)}</td>
                <td className="num">{big(i.value)}</td></tr>))}
            </tbody>
          </table></div>
        </div>

        {ix.deals.length > 0 && (
          <div className="section">
            <h2>Private-company deals by month</h2>
            <p>Acquisitions and investments in private companies found in public sources over the last year (<Link href="/deals">see the deals</Link>).</p>
            <div className="table-wrap ref-table"><table>
              <thead><tr><th>Month</th><th className="num">Deals found</th></tr></thead>
              <tbody>{ix.deals.map((d) => <tr key={d.month}><td>{monthName(d.month + "-01")}</td><td className="num">{d.count.toLocaleString()}</td></tr>)}</tbody>
            </table></div>
          </div>
        )}
        <p className="disclaimer">Estimates, not reported financials: each company&apos;s figure has a range, shown on its page. Totals add
          the middle estimates.</p>
      </main>
      <Footer />
    </>
  );
}
