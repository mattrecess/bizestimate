import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Footer from "@/components/Footer";
import Landing from "@/components/Landing";
import { cities, cityBySlug, deals, INDEX_MIN_CITY, industryBySlug, industryCounts, MIN_LISTED, sellers, slug, stateGlance, summary, top } from "@/lib/landing";
import { money } from "@/lib/format";
import { LAUNCHED, stateName, stateSlug } from "@/lib/states";
import { top100Published } from "@/lib/top100";
import { counties } from "@/lib/counties";

// The pages under /<state>: the state's industries, an industry statewide, and an industry in one city.
// /oklahoma has its own route folder (with the Top 100 and likely-sellers lists); every other launched state
// is served by app/[state], and both render these.

export function stateIndexMetadata(state: string) {
  const name = stateName(state);
  return {
    title: `${name} businesses by industry: revenue & EBITDA estimates | SeeBITDA`,
    description: `Browse ${name} private companies by industry and city, with estimated revenue, EBITDA, value and owners.`,
    alternates: { canonical: `/${stateSlug(state)}` },
  };
}

export async function StateIndex({ state }: { state: string }) {
  const name = stateName(state);
  const home = `/${stateSlug(state)}`;
  const rows = (await industryCounts(state)).sort((a, b) => a.ind.label.localeCompare(b.ind.label));
  const total = rows.reduce((n, r) => n + r.count, 0);
  const top100 = await top100Published(state).catch(() => false);
  const others = LAUNCHED.filter((c) => c !== state).sort((a, b) => stateName(a).localeCompare(stateName(b)));
  const glance = await stateGlance(state).catch(() => null);
  const countyList = (await counties(state).catch(() => [])).slice().sort((a, b) => a.label.localeCompare(b.label));
  const big = (n: number) => (n >= 1e12 ? `$${(n / 1e12).toFixed(1)} trillion` : money(n));
  return (
    <>
      <main className="page landing">
        <h1>{name} businesses by industry</h1>
        <p className="lede">Estimated revenue, EBITDA and value for {total.toLocaleString()} private companies across {name}, from
          public records. Pick an industry for a market report: what businesses are worth, typical revenue and margins,
          the largest companies and those likely to sell.</p>
        {top100 && <p><Link href={`${home}/top-100`}><b>{name}&apos;s 100 most valuable private companies →</b></Link></p>}
        {glance && glance.total > 0 && (
          <div className="section">
            <h2>{name} at a glance</h2>
            <p>{glance.total.toLocaleString()} private companies, with an estimated {big(glance.revenue)} in combined yearly
              revenue and {big(glance.value)} in combined value (SeeBITDA estimates from public records).</p>
            <h3>Most valuable industries</h3>
            <div className="table-wrap ref-table"><table>
              <thead><tr><th>Industry</th><th>Companies</th><th>Est. revenue</th><th>Est. value</th></tr></thead>
              <tbody>
                {glance.industries.map((r) => (
                  <tr key={r.label}><td><Link href={`${home}/${slug(r.label)}`}>{r.label}</Link></td><td>{r.count.toLocaleString()}</td>
                    <td>{big(r.revenue)}</td><td>{big(r.value)}</td></tr>
                ))}
              </tbody>
            </table></div>
            <h3>Largest business cities</h3>
            <ul className="city-list">
              {glance.cities.map((c) => (
                <li key={c.city}><b>{c.city}</b> {c.count.toLocaleString()} companies
                  {c.industries.length > 0 && <>: {c.industries.map((ind, i) => (
                    <span key={ind}>{i ? " · " : ""}<Link href={`${home}/${slug(ind)}/${slug(c.city)}`}>{ind}</Link></span>))}</>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {countyList.length > 0 && (<>
          <h2>Counties</h2>
          <div className="section">
            <ul className="link-grid">{countyList.map((c) => (
              <li key={c.slug}><Link href={`${home}/county/${c.slug}`}>{c.label}</Link> <span className="muted">{c.count.toLocaleString()}</span></li>))}</ul>
          </div>
        </>)}
        <h2>All industries</h2>
        <div className="section">
          <ul className="link-grid">
            {rows.map(({ ind, count }) => (
              <li key={ind.label}><Link href={`${home}/${slug(ind.label)}`}>{ind.label}</Link> <span>{count.toLocaleString()}</span></li>
            ))}
          </ul>
        </div>
        {others.length > 0 && (
          <div className="section">
            <h2>Other states</h2>
            <ul className="link-grid">
              {others.map((c) => <li key={c}><Link href={`/${stateSlug(c)}`}>{stateName(c)}</Link></li>)}
            </ul>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

export async function industryMetadata(state: string, industry: string) {
  const ind = industryBySlug(industry);
  if (!ind) return { title: "Not found" };
  const name = stateName(state);
  const s = await summary(state, ind);
  return {
    title: `${ind.label} in ${name}: what businesses are worth, owners & revenue (${s.count.toLocaleString()} companies) | SeeBITDA`,
    description: `${s.count.toLocaleString()} ${name} ${ind.label.toLowerCase()} businesses with estimated revenue, EBITDA and value. ` +
      `Typical revenue ${money(s.revenue_median)}.`,
    alternates: { canonical: `/${stateSlug(state)}/${slug(ind.label)}` },
  };
}

export async function IndustryPage({ state, industry }: { state: string; industry: string }) {
  const ind = industryBySlug(industry);
  if (!ind) notFound();
  const [s, rows, list, sell, recent] = await Promise.all([summary(state, ind), top(state, ind), cities(state, ind), sellers(state, ind), deals(state, ind)]);
  if (s.count < MIN_LISTED) notFound();
  return (<><Landing state={state} ind={ind} s={s} rows={rows} cities={list} sellers={sell} deals={recent} /><Footer /></>);
}

async function resolveCity(state: string, industry: string, city: string) {
  const ind = industryBySlug(industry);
  const c = ind ? await cityBySlug(state, ind, city) : null;
  return ind && c ? { ind, city: c.city } : null;
}

export async function cityMetadata(state: string, industry: string, city: string) {
  const r = await resolveCity(state, industry, city);
  if (!r) return { title: "Not found" };
  const s = await summary(state, r.ind, r.city);
  return {
    title: `${r.ind.label} in ${r.city}, ${state}: owners, revenue & what they're worth (${s.count.toLocaleString()} companies) | SeeBITDA`,
    description: `${s.count.toLocaleString()} ${r.ind.label.toLowerCase()} businesses in ${r.city}, ${stateName(state)}, with estimated ` +
      `revenue, EBITDA and value. Typical revenue ${money(s.revenue_median)}.`,
    alternates: { canonical: `/${stateSlug(state)}/${slug(r.ind.label)}/${slug(r.city)}` },
    ...(s.count < INDEX_MIN_CITY ? { robots: { index: false, follow: true } } : {}),
  };
}

export async function CityPage({ state, industry, city }: { state: string; industry: string; city: string }) {
  const r = await resolveCity(state, industry, city);
  if (!r) {
    // Too few businesses there for a page of their own (profiles link here): the statewide page.
    const ind = industryBySlug(industry);
    if (ind) redirect(`/${stateSlug(state)}/${slug(ind.label)}`);
    notFound();
  }
  const [s, rows, sell, recent] = await Promise.all([summary(state, r.ind, r.city), top(state, r.ind, r.city), sellers(state, r.ind, r.city), deals(state, r.ind, r.city)]);
  return (<><Landing state={state} ind={r.ind} city={r.city} s={s} rows={rows} sellers={sell} deals={recent} /><Footer /></>);
}
