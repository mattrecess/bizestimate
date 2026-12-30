import Link from "next/link";
import Footer from "@/components/Footer";
import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";
import { money } from "@/lib/format";
import { INDUSTRIES } from "@/lib/industries";
import { industryBySlug, slug } from "@/lib/landing";
import { industryMatch, launchedSql, notPublic, valueSql } from "@/lib/queries";
import { COVERAGE, LAUNCHED } from "@/lib/states";
import { authConfigured, currentUser } from "@/lib/auth";
import RadarButton from "@/components/RadarButton";
import { GoogleG } from "@/components/AccountMenu";

export const metadata = {
  title: `${COVERAGE} businesses likely to sell | SeeBITDA`,
  description: `${COVERAGE} private businesses showing signs of an upcoming sale: decades in business, founder still in charge, no successor, shrinking headcount.`,
  alternates: { canonical: "/likely-to-sell" },
};

const MIN_SCORE = 40;
const FREE_ROWS = 25;   // signed-out visitors see this many; a free account shows the rest
const REVENUE = [["", "Any revenue"], ["1000000", "$1M+"], ["2000000", "$2M+"], ["5000000", "$5M+"], ["10000000", "$10M+"], ["25000000", "$25M+"]];

type Row = { id: string; name: string; city: string; industry: string; est_revenue_mid: string | null; value: string | null;
  sell_score: number; sell_signals: string[] | null; owner_name: string | null };

// Cached a day per filter set, so ad visitors (whose URLs carry utm/gclid tags) don't wait on a cold query.
const sellers = unstable_cache(async (industry: string, city: string, min: number): Promise<[Row[], number]> => {
  const ind = industry ? INDUSTRIES.find((i) => i.label === industry) ?? null : null;
  const where = sql`${launchedSql} and not is_individual and coalesce(est_method, '') <> 'branch' and sell_score >= ${MIN_SCORE} and ${notPublic}
    ${ind ? sql`and (${industryMatch(ind.naics)})` : sql``}
    ${city ? sql`and lower(city) = ${city}` : sql``}
    ${min ? sql`and est_revenue_mid >= ${min}` : sql``}`;
  const [rows, [{ count }]] = await Promise.all([
    sql<Row[]>`select id, name, city, industry, est_revenue_mid, ${valueSql} as value, sell_score, sell_signals, owner_name
      from businesses where ${where} order by sell_score desc, est_revenue_mid desc nulls last, id limit 100`,
    sql<{ count: number }[]>`select count(*)::int as count from businesses where ${where}`,
  ]);
  return [rows.map((r) => ({ ...r })), count];
}, ["likely-to-sell-v1"], { revalidate: 86400 });

export default async function LikelyToSell({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await searchParams;
  const ind = p.industry ? industryBySlug(p.industry) : null;
  const city = (p.city ?? "").trim();
  const min = Number(p.min) || 0;
  const [[rows, count], user] = await Promise.all([
    sellers(ind?.label ?? "", city.toLowerCase(), min).catch((): [Row[], number] => [[], 0]),
    currentUser().catch(() => null),
  ]);
  // Back to this same list after signing in (filters kept; ad tracking tags dropped).
  const here = "/likely-to-sell" + (() => {
    const q = new URLSearchParams();
    for (const k of ["industry", "city", "min"]) if (p[k]) q.set(k, p[k]!);
    return q.size ? `?${q}` : "";
  })();
  const signIn = authConfigured() && !user ? `/api/auth/google?next=${encodeURIComponent(here)}` : null;
  const shown = signIn ? rows.slice(0, FREE_ROWS) : rows;
  return (
    <>
      <main className="page landing">
        <h1>Private businesses likely to sell soon</h1>
        <p className="lede">
          {count.toLocaleString()} businesses{ind ? ` in ${ind.label.toLowerCase()}` : ""}{city ? ` in ${city}` : ""} show
          several signs that an owner may be getting ready to sell: decades in business, the founder still running it, no
          family successor, or a shrinking workforce. Signals, not certainties: a good list to start conversations from.
        </p>
        {signIn && (
          <div className="signup-band">
            <div>
              <b>Free account:</b> see the top 100 for any industry or city, keep companies on your radar, and run 5 owner searches a month.
            </div>
            <a className="btn signin-google" href={signIn}><GoogleG /> Continue with Google</a>
          </div>
        )}
        <form className="sell-filters" method="get">
          <select name="industry" defaultValue={p.industry ?? ""} aria-label="Industry">
            <option value="">All industries</option>
            {INDUSTRIES.map((i) => <option key={i.label} value={slug(i.label)}>{i.label}</option>)}
          </select>
          <input name="city" defaultValue={city} placeholder="City" aria-label="City" />
          <select name="min" defaultValue={p.min ?? ""} aria-label="Revenue">
            {REVENUE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className="btn primary">Show</button>
        </form>
        <div className="section">
          {!rows.length ? <p className="disclaimer">No businesses match. Try fewer filters.</p> : (
            <table className="sell-table">
              <thead><tr><th>Business</th><th className="num">Est. revenue</th><th className="num hide-sm">Est. value</th><th className="num">Score</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="sell-name"><Link href={`/business/${r.id}`}><b>{r.name}</b></Link>
                        <RadarButton id={r.id} name={r.name} city={r.city} compact /></span>
                      <div className="disclaimer" style={{ margin: 0 }}>{[r.city, r.industry, r.owner_name && `Owner: ${r.owner_name}`].filter(Boolean).join(" · ")}</div>
                      {r.sell_signals?.length ? <ul className="signals">{r.sell_signals.map((s) => <li key={s}>{s}</li>)}</ul> : null}
                    </td>
                    <td className="num">{money(r.est_revenue_mid)}</td>
                    <td className="num hide-sm">{money(r.value)}</td>
                    <td className="num"><span className="badge warn">{r.sell_score}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {signIn && rows.length > shown.length && (
            <div className="signup-band signup-more">
              <div>
                <b>{(count - shown.length).toLocaleString()} more businesses</b> match this list. Sign in free to see the
                next {rows.length - shown.length}, with owners, estimated value and sale signals for each.
              </div>
              <a className="btn signin-google" href={signIn}><GoogleG /> See them free</a>
            </div>
          )}
          {!signIn && count > rows.length && <p className="disclaimer">Showing the top {rows.length} of {count.toLocaleString()}. Narrow by industry, city or revenue to see more.</p>}
        </div>
        <div className="section">
          <h2>How the score works</h2>
          <p>Points for years in business (15, 25 and 40+ years), a founder still in charge after 20 years, no family member
            on the team after 25 years, and a headcount down 20% or more on recent retirement-plan filings. Points come off
            for family already in the business and for a recent sale or investment. Businesses scoring {MIN_SCORE}+ are listed.
            Founding years come from public records and the company&apos;s own website; see the <Link href="/methodology">methodology</Link>.</p>
          <p>Guides: <Link href="/guides/find-off-market-businesses">how to find off-market businesses to buy</Link> ·{" "}
            <Link href="/guides/industries-likely-to-sell">which industries have the most likely sellers</Link></p>
        </div>
      </main>
      <Footer />
    </>
  );
}
