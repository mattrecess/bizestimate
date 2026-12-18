import Link from "next/link";
import Footer from "@/components/Footer";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { money } from "@/lib/format";
import { industryLabel } from "@/lib/industries";
import { isPro } from "@/lib/plan";
import { displayName } from "@/lib/seo";
import { likelySellers } from "@/lib/top100";
import UpgradeButton from "@/components/UpgradeButton";

export const dynamic = "force-dynamic";
// A lead list for Pro users, not a public ranking: it names owners who may be preparing to sell.
export const metadata = {
  title: "Top 100 Oklahoma business owners likely to sell | SeeBITDA Pro",
  description: "Oklahoma business owners showing the strongest signs of an upcoming sale, with each company's estimated value.",
  robots: { index: false, follow: false },
};
const FREE_ROWS = 3;

export default async function LikelySellers() {
  const [user, admin] = await Promise.all([currentUser(), isAdmin()]);
  const full = admin || isPro(user?.plan);
  const all = await likelySellers();
  // Only Pro users (and the admin) get every row; the rest aren't sent to anyone else's browser at all.
  const rows = full ? all : all.slice(0, FREE_ROWS);
  const year = new Date().getFullYear();
  return (
    <>
      <main className="page landing">
        <h1>Top 100 Oklahoma owners likely to sell</h1>
        <p className="lede">Owners of established Oklahoma companies (over $1M estimated revenue) showing the strongest signs
          of an upcoming sale: decades in business, the founder still in charge, no successor named, headcount trends and
          ownership changes. Signals from public records and companies&apos; own websites, not a statement that a business is for sale.</p>
        <div className="table-scroll">
          <table className="biz-table top100">
            <thead><tr><th className="num">#</th><th>Owner &amp; company</th><th className="hide-md">Industry</th><th>City</th>
              <th className="num hide-sm">Years</th><th className="num">Est. value</th><th className="num">Score</th><th className="hide-md">Why</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td className="num">{i + 1}</td>
                  <td className="t-name"><b>{r.owner_name}</b><div><Link href={`/business/${r.id}`}>{displayName(r.name)}</Link></div></td>
                  <td className="hide-md t-muted">{industryLabel(r.naics) ?? r.industry}</td>
                  <td className="t-muted">{r.city}</td>
                  <td className="num hide-sm">{r.founded ? year - r.founded : "—"}</td>
                  <td className="num t-strong">{r.est_value_mid ? money(r.est_value_mid) : money(r.est_revenue_mid) + " rev"}</td>
                  <td className="num"><span className="badge warn">{r.sell_score}</span></td>
                  <td className="hide-md t-muted">{(r.sell_signals ?? []).slice(0, 2).join("; ")}</td>
                </tr>
              ))}
              {!full && all.length > FREE_ROWS && (
                <tr className="t-upsell"><td colSpan={8}><div>
                  <b>{(all.length - FREE_ROWS).toLocaleString()} more owners</b> on this list, with their companies&apos; estimated value and contact info.
                  <UpgradeButton signedIn={!!user} />
                </div></td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="disclaimer">Updated nightly. See <Link href="/methodology">how estimates work</Link>.</p>
      </main>
      <Footer />
    </>
  );
}
