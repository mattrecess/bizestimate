import Link from "next/link";
import { notFound } from "next/navigation";
import Footer from "@/components/Footer";
import { money } from "@/lib/format";
import { slug } from "@/lib/industries";
import { industryBySlugAll, industryProfile, manyOf, MIN_COMPANIES, oneOf, valueDrivers } from "@/lib/industry-value";
import { industryMultiples } from "@/lib/multiples-page";
import { SITE_URL } from "@/lib/site";
import { stateName, stateSlug } from "@/lib/states";
import { multipleFor } from "@/lib/valuation";

// "What is a [industry] business worth?": typical multiples by size (the same ones the calculator and company pages
// use), and the industry's own figures nationwide. Rendered on first visit, then kept a day.
export const revalidate = 86400;
export const maxDuration = 60;
export async function generateStaticParams() { return []; }

const SIZES = [250_000, 500_000, 1_000_000, 2_000_000, 5_000_000];
const x = (m: number | null | undefined) => (m ? `${m.toFixed(1)}x` : "—");
const fmt = (n: number) => n.toLocaleString("en-US");

async function load(industrySlug: string) {
  const ind = industryBySlugAll(industrySlug);
  if (!ind) return null;
  const [mults, profile] = await Promise.all([industryMultiples().catch(() => []), industryProfile(ind.label).catch(() => null)]);
  const m = mults.find((r) => r.label === ind.label);
  if (!m || m.count < MIN_COMPANIES || !m.multiple_median) return null;
  return { ind, m, profile };
}

export async function generateMetadata({ params }: { params: Promise<{ industry: string }> }) {
  const d = await load((await params).industry);
  if (!d) return { title: "Not found" };
  const at1m = multipleFor(d.ind.naics[0], 1e6);
  const title = `What is ${oneOf(d.ind.label)} worth? (2026) | SeeBITDA`;
  const description = `What ${manyOf(d.ind.label)} sell for, by size: about ${x(multipleFor(d.ind.naics[0], 250_000))} EBITDA for small ` +
    `companies and ${x(at1m)} at $1M of EBITDA, with revenue, margins and likely sellers from ${fmt(d.m.count)} private US businesses.`;
  return { title, description, alternates: { canonical: `/value-my-business/${slug(d.ind.label)}` } };
}

export default async function IndustryValue({ params }: { params: Promise<{ industry: string }> }) {
  const d = await load((await params).industry);
  if (!d) notFound();
  const { ind, m, profile: p } = d;
  const code = ind.naics[0];
  const name = manyOf(ind.label);
  const one = oneOf(ind.label);
  const s = slug(ind.label);
  const rows = SIZES.map((e) => ({ e, mult: multipleFor(code, e) })).map((r) => ({ ...r, value: r.e * r.mult }));
  const small = rows[0].mult, at1m = rows[2].mult;
  const total = p?.count || m.count;
  const share = p && p.count ? (100 * p.sellers) / p.count : null;
  const faq = [
    { q: `What multiple does ${one} sell for?`,
      a: `Small ${name} (around $250,000 of EBITDA) are typically valued near ${x(small)} EBITDA; at $1 million of EBITDA about ${x(at1m)}, ` +
        `and more for larger companies. Across ${fmt(total)} private ${name}, the median of SeeBITDA's estimates is ${x(m.multiple_median)}.` },
    ...(p?.rev_median ? [{ q: `How much revenue does ${one} make?`,
      a: `The median private ${oneOf(ind.label).replace(/^an? /, "")} has estimated revenue of about ${money(p.rev_median)}; the middle half fall between ${money(p.rev_p25)} and ${money(p.rev_p75)}.` }] : []),
    { q: `How do I value ${one.replace(/^an? /, "my ")}?`,
      a: `Start with EBITDA (or owner earnings for very small businesses), apply a multiple for your size and industry, then adjust for recurring revenue, ` +
        `customer concentration and how much the business depends on you. SeeBITDA's free calculator does the first two steps.` },
  ];
  const ld = [{
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "What's my business worth?", item: `${SITE_URL}/value-my-business` },
      { "@type": "ListItem", position: 2, name: ind.label, item: `${SITE_URL}/value-my-business/${s}` },
    ],
  }];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <main className="page guide">
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/value-my-business">What&apos;s my business worth?</Link></nav>
        <h1>What is {one} worth?</h1>
        <p className="lede">
          Most small {name} are valued at around <b>{x(small)} EBITDA</b>. At $1 million of EBITDA the typical
          multiple is about <b>{x(at1m)}</b>, and it rises with size. Below are typical values by size, and what we see
          across {fmt(total)} private {name} in the US.
        </p>

        <div className="section">
          <h2>Typical value by size</h2>
          <table className="sell-table">
            <thead><tr><th>EBITDA</th><th className="num">Typical multiple</th><th className="num">Typical value</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.e}><td>{money(r.e)}</td><td className="num">{x(r.mult)}</td><td className="num"><b>{money(r.value)}</b></td></tr>
            ))}</tbody>
          </table>
          <p className="disclaimer">Multiples combine size (larger companies sell for more) with an adjustment for this industry, from
            published private-company deal data. See <Link href="/ebitda-multiples">EBITDA multiples by industry</Link> and the{" "}
            <Link href="/methodology">methodology</Link>.</p>
          <p><Link className="btn primary" href={`/value-my-business?industry=${s}`}>Value {one.replace(/^an? /, "your ")}</Link></p>
        </div>

        {p && (
          <div className="section">
            <h2>{name[0].toUpperCase() + name.slice(1)} in numbers</h2>
            <table className="sell-table"><tbody>
              <tr><td>Private {name} in the US</td><td className="num"><b>{fmt(p.count)}</b></td></tr>
              {p.rev_median != null && <tr><td>Median estimated revenue</td><td className="num"><b>{money(p.rev_median)}</b></td></tr>}
              {p.rev_p25 != null && <tr><td>Middle half of companies</td><td className="num">{money(p.rev_p25)} – {money(p.rev_p75)}</td></tr>}
              {p.margin != null && <tr><td>Median estimated EBITDA margin</td><td className="num">{(100 * p.margin).toFixed(1)}%</td></tr>}
              {m.ebitda_median != null && <tr><td>Median estimated EBITDA</td><td className="num">{money(m.ebitda_median)}</td></tr>}
              <tr><td>With $1M+ revenue</td><td className="num">{fmt(p.r1)}</td></tr>
              <tr><td>With $5M+ revenue</td><td className="num">{fmt(p.r5)}</td></tr>
              <tr><td>With $25M+ revenue</td><td className="num">{fmt(p.r25)}</td></tr>
              <tr><td>Median multiple of our estimates (all sizes)</td><td className="num">{x(m.multiple_median)}</td></tr>
            </tbody></table>
            <p className="disclaimer">Figures are SeeBITDA estimates from public records (payroll, loans, filings and industry
              benchmarks), not reported financials. Public companies, branches and sole proprietors are left out.</p>
          </div>
        )}

        {p && p.sellers > 0 && (
          <div className="section">
            <h2>{name[0].toUpperCase() + name.slice(1)} likely to sell</h2>
            <p><b>{fmt(p.sellers)}</b> private {name}{share != null ? <> ({share.toFixed(1)}%)</> : null} show several
              signs that the owner may be getting ready to sell: decades in business, the founder still in charge, no family
              successor, or a shrinking headcount. <Link href={`/likely-to-sell?industry=${s}`}>See the list</Link>, or read{" "}
              <Link href="/guides/industries-likely-to-sell">which industries have the most likely sellers</Link>.</p>
          </div>
        )}

        {p && p.states.length > 0 && (
          <div className="section">
            <h2>Where they are</h2>
            <div className="two-col">
              <div>
                <h3>Top states</h3>
                <ol>{p.states.map((r) => (
                  <li key={r.state}><Link href={`/${stateSlug(r.state)}/${s}`}>{stateName(r.state)}</Link> · {fmt(r.count)}</li>
                ))}</ol>
              </div>
              {p.cities.length > 0 && (
                <div>
                  <h3>Top cities</h3>
                  <ol>{p.cities.map((r) => <li key={r.city + r.state}>{r.city}, {r.state} · {fmt(r.count)}</li>)}</ol>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="section">
          <h2>What moves the price</h2>
          <ul>{valueDrivers(code).map((t) => <li key={t}>{t}</li>)}</ul>
        </div>

        <div className="section">
          <h2>Common questions</h2>
          <dl>{faq.map((f) => <div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>)}</dl>
        </div>
      </main>
      <Footer />
    </>
  );
}
