import Link from "next/link";
import Footer from "@/components/Footer";
import { money } from "@/lib/format";
import { INDUSTRIES, slug } from "@/lib/industries";
import { industryCounts, MIN_LISTED } from "@/lib/landing";
import { industryMultiples } from "@/lib/multiples-page";
import { SITE_URL } from "@/lib/site";
import { COVERAGE, COVERAGE_IN, LAUNCHED, stateName, stateSlug } from "@/lib/states";
import { multipleFor, SIZE } from "@/lib/valuation";

// Rendered on request (its figures are cached for a day in lib/multiples-page.ts and lib/landing.ts), not while the
// site builds: a build that needs the database can't deploy a rollback while the database is struggling (Dec 31).
export const dynamic = "force-dynamic";

export const metadata = {
  title: "EBITDA multiples by industry (2026) | SeeBITDA",
  description: "What private businesses sell for, as a multiple of EBITDA, by industry and size: medians from SeeBITDA's estimates for " +
    "private companies in " + COVERAGE_IN + ", from public records.",
  alternates: { canonical: "/ebitda-multiples" },
};

const x = (m: number | null | undefined) => (m ? `${m.toFixed(1)}x` : "—");

export default async function EbitdaMultiples() {
  const [rows, ...perState] = await Promise.all([industryMultiples(), ...LAUNCHED.map((s) => industryCounts(s))]);
  const byLabel = new Map(rows.map((r) => [r.label, r]));
  const states = [...LAUNCHED].sort((a, b) => stateName(a).localeCompare(stateName(b)));
  // Which states have a page for each industry (enough businesses listed).
  const pages = (label: string) => states.filter((s) => (perState[LAUNCHED.indexOf(s)] ?? []).some((c) => c.ind.label === label && c.count >= MIN_LISTED));
  const list = INDUSTRIES.map((ind) => ({ ind, r: byLabel.get(ind.label) }))
    .filter(({ r }) => r && r.count >= 50 && r.multiple_median)
    .map((row) => ({ ...row, at1m: multipleFor(row.ind.naics[0], 1e6) }))
    // Most small businesses sit at the 3x floor, so industries differ by what larger companies fetch: sort by the
    // typical multiple at $1M of EBITDA, then the $500K–$2M median.
    .sort((a, b) => b.at1m - a.at1m || (b.r!.mid ?? 0) - (a.r!.mid ?? 0));
  const total = list.reduce((n, { r }) => n + r!.count, 0);
  const top = list.slice(0, 3).map(({ ind, at1m }) => `${ind.label.toLowerCase()} (${x(at1m)})`).join(", ");
  const bottom = list.slice(-2).map(({ ind, at1m }) => `${ind.label.toLowerCase()} (${x(at1m)})`).join(" and ");
  const faq = [
    { q: "What is an EBITDA multiple?", a: "A business's sale price divided by its EBITDA (earnings before interest, taxes, depreciation and amortization). A company with $1 million of EBITDA that sells for $4.5 million sold for 4.5x." },
    { q: "What multiple do small businesses sell for?", a: `Most private businesses with under $500,000 of EBITDA sell for roughly ${x(SIZE[1][1])}–${x(SIZE[2][1])} EBITDA; size matters more than industry. Larger companies earn higher multiples: about ${x(SIZE[3][1])} at $1 million of EBITDA and ${x(SIZE[5][1])} at $5 million, before the industry adjustment.` },
    { q: "Which industries sell for the highest multiples?", a: `For a company with $1 million of EBITDA, the highest typical multiples are ${top}; the lowest are ${bottom}. Below about $500,000 of EBITDA most industries sell near the 3x floor.` },
    { q: "Where do these numbers come from?", a: `Medians of SeeBITDA's estimated value ÷ estimated EBITDA for ${total.toLocaleString()} private companies in ${COVERAGE_IN}. Estimates are built from public records (retirement-plan filings, PPP and SBA loans, federal registrations) and published sale multiples; see the methodology.` },
  ];
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Dataset", name: "EBITDA multiples by industry", description: metadata.description, url: `${SITE_URL}/ebitda-multiples`,
        creator: { "@type": "Organization", name: "SeeBITDA", url: SITE_URL }, isAccessibleForFree: true,
        variableMeasured: ["Median EV/EBITDA multiple", "Median EBITDA", "Businesses"] },
      { "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <main className="page">
        <h1>EBITDA multiples by industry</h1>
        <p className="lede">What private businesses are worth as a multiple of EBITDA, by industry and size: medians of our estimates for
          {" "}{total.toLocaleString()} private companies in {COVERAGE_IN}.</p>

        <div className="section">
          <h2>Multiples by industry and size</h2>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Industry</th><th className="num">Typical at $1M EBITDA</th><th className="num hide-sm">EBITDA under $500K</th>
                <th className="num">$500K–$2M</th><th className="num hide-sm">$2M+</th>
                <th className="num hide-sm">Median EBITDA</th><th className="num hide-sm">Businesses</th></tr></thead>
              <tbody>
                {list.map(({ ind, r, at1m }) => (
                  <tr key={ind.label}>
                    <td>{ind.label}</td>
                    <td className="num"><strong>{x(at1m)}</strong></td>
                    <td className="num hide-sm">{x(r!.small)}</td>
                    <td className="num">{x(r!.mid)}</td>
                    <td className="num hide-sm">{x(r!.large)}</td>
                    <td className="num hide-sm">{money(r!.ebitda_median)}</td>
                    <td className="num hide-sm">{r!.count.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="disclaimer">&ldquo;Typical at $1M EBITDA&rdquo; is the multiple our model gives a company of that size in the
            industry; the EBITDA columns are medians of estimated value ÷ estimated EBITDA for the companies of that size we list. Estimates, not appraisals. <Link href="/methodology">How estimates work</Link>.</p>
        </div>

        <div className="section">
          <h2>Bigger companies sell for higher multiples</h2>
          <table>
            <thead><tr><th>EBITDA</th><th className="num">Typical multiple (before industry adjustment)</th></tr></thead>
            <tbody>
              {SIZE.map(([floor, m], i) => (
                <tr key={floor}><td>{i + 1 < SIZE.length ? `${money(floor)}–${money(SIZE[i + 1][0])}` : `${money(floor)}+`}</td><td className="num">{x(m)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="section">
          <h2>Questions</h2>
          <dl className="guide-faq">{faq.map((f) => (<div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>))}</dl>
        </div>

        <div className="section">
          <h2>Companies and values by industry and state</h2>
          {list.map(({ ind }) => {
            const where = pages(ind.label);
            return where.length ? (
              <p key={ind.label}><strong>{ind.label}:</strong>{" "}
                {where.map((s, i) => (<span key={s}>{i ? " · " : ""}<Link href={`/${stateSlug(s)}/${slug(ind.label)}`}>{stateName(s)}</Link></span>))}
              </p>
            ) : null;
          })}
          <p>Own a business? <Link href="/value-my-business">Estimate what yours is worth</Link>.</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
