import Link from "next/link";
import GuideLayout, { guideMetadata } from "@/components/GuideLayout";
import { guide } from "@/lib/guides";
import { slug } from "@/lib/landing";

const g = guide("industries-likely-to-sell");
export const metadata = guideMetadata(g);

// From one pass over SeeBITDA's data on Dec 30, 2026 (tools/article_data.py): private businesses (no public companies,
// branches or individuals) and those scoring 40+ on the sale-likelihood score. Industries with 5,000+ businesses.
const TOP: [string, number, number][] = [
  ["Funeral homes", 9576, 678],
  ["Law firms", 127228, 5596],
  ["Excavation & site work", 18476, 522],
  ["Dentists", 106260, 2871],
  ["Accounting & tax", 82358, 2213],
  ["Road & utility construction", 28575, 747],
  ["Commercial construction", 48242, 1200],
  ["Machine shops & fabrication", 41129, 1010],
  ["Insurance agencies", 76546, 1839],
  ["Car dealers", 51155, 1247],
  ["Engineering & architecture", 75024, 1713],
  ["Hardware & building supply", 28222, 635],
  ["Plumbing, heating & air", 66981, 1481],
  ["Electricians", 48195, 1047],
  ["Doctors & clinics", 149868, 2725],
  ["Roofing", 14351, 260],
  ["Wholesale & distribution", 189063, 2931],
  ["Manufacturing", 207371, 3208],
  ["Printing", 20535, 289],
  ["Concrete & foundations", 12698, 175],
];
const LOW: [string, number, number][] = [
  ["Hair & beauty salons", 120632, 167],
  ["Child care", 39899, 43],
  ["Gyms & fitness", 33212, 42],
  ["Home health & senior care", 65182, 89],
  ["Restaurants", 310213, 787],
  ["Trucking & freight", 249195, 809],
  ["IT & software", 76697, 232],
];
const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(1)}%`;
const fmt = (n: number) => n.toLocaleString("en-US");
const list = (label: string) => `/likely-to-sell?industry=${slug(label)}`;

export default function Article() {
  return (
    <GuideLayout g={g}>
      <p className="lede">
        Of 5.3 million private US businesses in SeeBITDA&apos;s data, 55,857 (about 1 in 94) show several signs that the
        owner may be getting ready to sell. Those signs cluster heavily by industry: in funeral homes it&apos;s 1 in 14; in
        hair salons it&apos;s about 1 in 700.
      </p>

      <div className="section">
        <h2>The short version</h2>
        <ul>
          <li><b>Funeral homes lead by far:</b> 7.1% of them score as likely sellers, more than 6 times the average.</li>
          <li><b>Licensed professional practices come next:</b> law firms (4.4%), dentists (2.7%), accounting and tax
            firms (2.7%) and insurance agencies (2.4%).</li>
          <li><b>Then the trades that build things:</b> excavation, road and commercial construction, machine shops,
            plumbing and HVAC, and electricians, all between 2.2% and 2.8%.</li>
          <li><b>Young, high-turnover industries rarely show the signs:</b> salons, child care, gyms and home care are at
            about 0.1%.</li>
          <li><b>They&apos;re real companies:</b> 27,169 of the likely sellers have estimated revenue of $1–5 million,
            13,486 have $5–25 million, and 4,251 have more than $25 million.</li>
        </ul>
      </div>

      <div className="section">
        <h2>Industries with the highest share of likely sellers</h2>
        <p>Industries with at least 5,000 private businesses. &quot;Likely sellers&quot; score 40 or more on SeeBITDA&apos;s
          sale-likelihood score (how it works is below).</p>
        <table className="sell-table">
          <thead><tr><th>Industry</th><th className="num">Businesses</th><th className="num">Likely sellers</th><th className="num">Share</th></tr></thead>
          <tbody>
            {TOP.map(([label, n, s], i) => (
              <tr key={label}>
                <td>{i + 1}. <Link href={list(label)}>{label}</Link></td>
                <td className="num">{fmt(n)}</td><td className="num">{fmt(s)}</td><td className="num"><b>{pct(s, n)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="disclaimer">All industries together: 55,857 of 5,256,683 private businesses (1.1%).</p>
      </div>

      <div className="section">
        <h2>And the lowest</h2>
        <table className="sell-table">
          <thead><tr><th>Industry</th><th className="num">Businesses</th><th className="num">Likely sellers</th><th className="num">Share</th></tr></thead>
          <tbody>
            {LOW.map(([label, n, s]) => (
              <tr key={label}>
                <td>{label}</td><td className="num">{fmt(n)}</td><td className="num">{fmt(s)}</td><td className="num">{pct(s, n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section">
        <h2>Why these industries?</h2>
        <p><b>Funeral homes</b> are the classic succession problem. Many have been in one family for generations, they
          need a licensed funeral director to run them, and the next generation often doesn&apos;t want the work. Large
          operators have bought funeral homes for decades, so owners know a buyer is out there.</p>
        <p><b>Law, dental, accounting and insurance practices</b> are built around one licensed owner. A practice
          founded in the 1980s or 1990s often still has its founder in charge, with no partner lined up to take over. When
          that owner retires, the practice is sold or it closes.</p>
        <p><b>Construction trades and machine shops</b> were founded in large numbers from the 1970s to the 1990s. They
          tend to be owner-operated, hard to start from scratch (equipment, licenses, crews, customer relationships), and
          attractive to buyers for exactly that reason.</p>
        <p><b>Salons, gyms, child care and home care</b> skew young. Most of these businesses haven&apos;t been around
          long enough to show the signs, and many close or change hands informally before they would.</p>
      </div>

      <div className="section">
        <h2>When the likely sellers were founded</h2>
        <p>Where the founding year is known, 40% of likely sellers were founded in the 1990s, 25% in the 1980s, 13% in the
          1970s and 10% before 1970. The rest were founded in 2000 or 2001: the score only counts businesses at least 25
          years old as a strong sign, so nothing younger qualifies on age alone.</p>
      </div>

      <div className="section">
        <h2>How the score works, and its limits</h2>
        <p>SeeBITDA gives points for years in business (15, 25 and 40+ years), a founder still in charge after 20 years,
          no family member on the team after 25 years, and a headcount down 20% or more on recent retirement-plan
          filings. Points come off for family already in the business and for a recent sale or investment. Founding
          years come from state business filings and companies&apos; own websites. More detail is in the{" "}
          <Link href="/methodology">methodology</Link>.</p>
        <p>Three limits worth knowing:</p>
        <ul>
          <li><b>Signals, not certainties.</b> A high score means an owner is more likely than average to be thinking
            about a sale, not that the business is for sale.</li>
          <li><b>States aren&apos;t comparable yet.</b> Some states&apos; business filings include founding dates and
            others don&apos;t, so the count of likely sellers depends heavily on the state. That&apos;s why this
            article compares industries, not states.</li>
          <li><b>Revenue figures are estimates</b> built from public records such as payroll, loans and industry
            benchmarks, not reported financials.</li>
        </ul>
      </div>

      <div className="section">
        <h2>See the companies</h2>
        <p>Every likely seller is listed by industry, city and size on <Link href="/likely-to-sell">Likely to sell</Link>,
          with estimated revenue, value, owner (where known) and the signals behind each score. Click any industry in
          the table above to see its list. For how to approach the owners, see{" "}
          <Link href="/guides/find-off-market-businesses">how to find off-market businesses to buy</Link>.</p>
      </div>
    </GuideLayout>
  );
}
