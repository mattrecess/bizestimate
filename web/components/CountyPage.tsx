import Link from "next/link";
import { notFound } from "next/navigation";
import Footer from "@/components/Footer";
import { counties, countyBySlug } from "@/lib/counties";
import { money } from "@/lib/format";
import { slug } from "@/lib/landing";
import { SITE_URL } from "@/lib/site";
import { stateName, stateSlug } from "@/lib/states";

// /<state>/county/<county>: one county's private companies (lib/counties.ts).
const big = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)} trillion` : money(n));

export async function countyMetadata(state: string, county: string) {
  const c = await countyBySlug(state, county);
  if (!c) return { title: "Not found" };
  return {
    title: `Businesses in ${c.label}, ${state}: largest private companies, owners & value (${c.count.toLocaleString()}) | SeeBITDA`,
    description: `${c.count.toLocaleString()} private companies in ${c.label}, ${stateName(state)}, with about ${big(c.revenue)} in combined ` +
      `estimated revenue. Largest companies, top industries and towns, with estimated revenue, EBITDA, value and owners.`,
    alternates: { canonical: `/${stateSlug(state)}/county/${c.slug}` },
  };
}

export async function CountyPage({ state, county }: { state: string; county: string }) {
  const c = await countyBySlug(state, county);
  if (!c) notFound();
  const home = `/${stateSlug(state)}`;
  const name = stateName(state);
  const neighbours = (await counties(state)).filter((x) => x.slug !== c.slug).slice(0, 30);
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name, item: `${SITE_URL}${home}` },
    { "@type": "ListItem", position: 2, name: c.label, item: `${SITE_URL}${home}/county/${c.slug}` }] };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
      <main className="page">
        <nav className="crumbs"><Link href={home}>{name}</Link> › {c.label}</nav>
        <h1>Private companies in {c.label}, {name}</h1>
        <p>{c.count.toLocaleString()} private companies with estimates, about {big(c.revenue)} in combined yearly revenue and {big(c.value)} in
          estimated value.{c.likely ? ` ${c.likely.toLocaleString()} show signs they may sell soon.` : ""} Figures are SeeBITDA estimates from
          public records (<Link href="/methodology">how</Link>).</p>
        <div className="section">
          <h2>Largest private companies in {c.label}</h2>
          <div className="table-wrap"><table>
            <thead><tr><th>Company</th><th>Town</th><th className="hide-sm">Industry</th><th className="num">Est. revenue</th><th className="num hide-sm">Est. value</th></tr></thead>
            <tbody>{c.top.map((r) => (
              <tr key={r.id}><td><Link href={`/business/${r.id}`}>{r.name}</Link></td><td>{r.city}</td><td className="hide-sm">{r.industry ?? "—"}</td>
                <td className="num">{money(r.est_revenue_mid)}</td><td className="num hide-sm">{money(r.est_value_mid)}</td></tr>))}
            </tbody>
          </table></div>
        </div>
        {c.industries.length > 0 && (
          <div className="section">
            <h2>Most valuable industries</h2>
            <div className="table-wrap ref-table"><table>
              <thead><tr><th>Industry</th><th className="num">Companies</th><th className="num">Est. value</th></tr></thead>
              <tbody>{c.industries.map((i) => (
                <tr key={i.label}><td><Link href={`${home}/${slug(i.label)}`}>{i.label} in {name}</Link></td>
                  <td className="num">{i.count.toLocaleString()}</td><td className="num">{money(i.value)}</td></tr>))}
              </tbody>
            </table></div>
          </div>
        )}
        {c.cities.length > 0 && (
          <div className="section">
            <h2>Towns and cities</h2>
            <ul className="city-list">{c.cities.map((t) => <li key={t.city}><b>{t.city}</b> {t.count.toLocaleString()} companies</li>)}</ul>
          </div>
        )}
        <div className="section">
          <h2>Other counties in {name}</h2>
          <ul className="link-grid">{neighbours.map((x) => <li key={x.slug}><Link href={`${home}/county/${x.slug}`}>{x.label}</Link></li>)}</ul>
        </div>
      </main>
      <Footer />
    </>
  );
}
