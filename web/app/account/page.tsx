import Link from "next/link";
import { redirect } from "next/navigation";
import Footer from "@/components/Footer";
import ProButtons from "@/components/ProButtons";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isPro, isUnlimited } from "@/lib/plan";
import { billingTables } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your account | SeeBITDA", robots: { index: false, follow: false } };

export default async function Account({ searchParams }: { searchParams: Promise<{ welcome?: string; upgrade?: string }> }) {
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/api/auth/google?next=${encodeURIComponent("/account" + (sp.upgrade ? `?upgrade=${sp.upgrade === "annual" ? "annual" : "1"}` : ""))}`);
  await billingTables();
  const [b] = await sql<{ stripe_customer_id: string | null; subscription_status: string | null; renews: string | null }[]>`
    select stripe_customer_id, subscription_status, to_char(plan_renews_at, 'FMMonth FMDD, YYYY') as renews
    from users where id = ${user.id}`;
  const pro = isPro(user.plan);
  const label = isUnlimited(user.plan) ? "Unlimited" : pro ? "Pro" : "Free";
  const status = b?.subscription_status;
  return (
    <>
      <main className="page account-page">
        <h1>Your account</h1>
        {sp.welcome && pro && <div className="notice good">Welcome to SeeBITDA Pro. Everything is unlocked.</div>}
        {sp.welcome && !pro && <div className="notice">Thanks! Your payment is processing; Pro turns on within a minute. Refresh this page shortly.</div>}
        <div className="section">
          <p><b>{user.name}</b><br /><span className="muted">{user.email}</span></p>
          <p>Plan: <b>{label}</b>
            {pro && status === "past_due" && <> · <span className="badge warn">payment failed; please update your card</span></>}
            {pro && b?.renews && status !== "canceled" && <span className="muted"> · renews {b.renews}</span>}</p>
          {!pro && <p>Free accounts get contact info for 5 companies and 5 owner searches a month, and the first 3 rows of tables.
            {" "}<Link href="/pro">See what Pro adds</Link>.</p>}
          {!isUnlimited(user.plan) && <ProButtons signedIn pro={pro} hasBilling={!!b?.stripe_customer_id} autoStart={sp.upgrade === "annual" ? "annual" : !!sp.upgrade} />}
        </div>
        <div className="section">
          <p><Link href="/radar">My Radar</Link> · <Link href="/terms">Terms</Link></p>
        </div>
      </main>
      <Footer />
    </>
  );
}
