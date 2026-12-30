import Link from "next/link";
import Footer from "@/components/Footer";
import ProButtons from "@/components/ProButtons";
import { authConfigured, currentUser } from "@/lib/auth";
import { isPro } from "@/lib/plan";
import { COVERAGE, LAUNCHED } from "@/lib/states";

export const dynamic = "force-dynamic";
export const metadata = {
  title: `SeeBITDA Pro: ${COVERAGE} private company data | $99/month`,
  description: `SeeBITDA Pro: every ${COVERAGE} private company in a sortable table, owners' contact info, unlimited owner searches, the likely-sellers list and Excel export. $99 a month, cancel anytime.`,
  alternates: { canonical: "/pro" },
};

const FEATURES: [string, string][] = [
  ["The full table", "Every business in a search as a sortable table: estimated revenue, EBITDA, value, owner, banks. Free accounts see 3 rows."],
  ["Owner contact info", "Owners' email and phone where we've found or can predict them, for up to 300 companies a month (free: 5)."],
  ["Unlimited owner searches", "Search the web for the owner and executives of any company (free: 5 a month)."],
  ["Likely sellers", "Owners most likely to sell: long-held companies with an owner of retirement age."],
  ["Export to Excel", "Download any list with estimates, owners and contact info."],
  ["Bankers", "Find commercial bankers at a company's banks in its city."],
  ["Benefits brokers and premiums", "Who brokers a company's health, dental and life insurance, what they're paid, and the premiums, from its Form 5500 filings."],
];

export default async function Pro() {
  const user = authConfigured() ? await currentUser() : null;
  const pro = isPro(user?.plan);
  return (
    <>
      <main className="page pro-page">
        <h1>SeeBITDA Pro</h1>
        <p className="pro-lede">For buyers, brokers, bankers and advisors who work with {COVERAGE} private companies.</p>
        <div className="pro-price"><b>$99</b>/month <span className="muted">· or $990/year (2 months free) · cancel anytime</span></div>
        {pro ? <p><b>You&apos;re on Pro.</b> <Link href="/account">Your account</Link></p>
          : <ProButtons signedIn={!!user} pro={false} hasBilling={false} />}
        <div className="pro-grid">
          {FEATURES.map(([h, p]) => <div key={h} className="pro-feature"><h2>{h}</h2><p>{p}</p></div>)}
        </div>
        <div className="section">
          <h2>Good to know</h2>
          <p>Billed monthly or yearly through Stripe. Cancel anytime from your account; Pro stays on until the end of the
            period you&apos;ve paid for. Revenue, EBITDA and value figures are estimates, not reported financials
            (<Link href="/methodology">how estimates work</Link>). Owner phone numbers are for one-to-one business
            outreach only (<Link href="/terms">terms</Link>).</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
