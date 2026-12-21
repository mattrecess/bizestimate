import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { billingTables, ensureWebhook, keyKind, liveMode, portalConfiguration, proPriceId, stripeConfigured, webhookSecret } from "@/lib/stripe";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users | Admin | SeeBITDA", robots: { index: false, follow: false } };

type U = { id: string; email: string; name: string | null; plan: string; contact_terms_at: string | null; created_at: string;
  last_sign_in: string; saved: number; lookups: number; wants_pro: boolean; subscription_status?: string | null };

// "Set up Stripe": makes the Pro price, the webhook endpoint and the billing-portal settings in Stripe.
async function setupStripe() {
  "use server";
  await guard();
  await billingTables();
  let msg: string;
  try {
    await proPriceId();
    const w = await ensureWebhook();
    await portalConfiguration();
    msg = `Stripe is ready (webhook ${w}).`;
  } catch (e) { msg = `Stripe setup failed: ${(e as Error).message}`; }
  redirect(`/admin/users?stripe=${encodeURIComponent(msg)}`);
}

async function guard() {
  if (!(await isAdmin())) redirect("/admin");
}

// Stripe sets the plan for paying customers; it can also be set here by hand (e.g. a pilot customer).
// Setting a paying customer to Free here does not cancel their Stripe subscription.
async function setPlan(form: FormData) {
  "use server";
  await guard();
  const plan = ["pro", "unlimited"].includes(String(form.get("plan"))) ? String(form.get("plan")) : "free";
  await sql`update users set plan = ${plan} where id = ${String(form.get("id") ?? "")}`;
  revalidatePath("/admin/users");
}

export default async function Users({ searchParams }: { searchParams: Promise<{ stripe?: string }> }) {
  await guard();
  const note = (await searchParams).stripe;
  await billingTables();
  const stripeOn = stripeConfigured();
  const hooked = stripeOn && !!(await webhookSecret());
  const [{ paying }] = await sql<{ paying: number }[]>`select count(*)::int as paying from users
    where subscription_status in ('active', 'trialing', 'past_due')`;
  await sql`alter table users add column if not exists plan text not null default 'free'`;
  await sql`alter table users add column if not exists contact_terms_at timestamptz`;
  await sql`create table if not exists pro_interest (user_id bigint primary key, created_at timestamptz not null default now())`;
  const users = await sql<U[]>`
    select u.id, u.email, u.name, u.plan, u.contact_terms_at::text, u.created_at::text, u.last_sign_in::text,
      (select count(*)::int from user_saved_businesses s where s.user_id = u.id) as saved,
      (select count(*)::int from owner_contact_reveals r where r.user_id = u.id and r.revealed_at >= date_trunc('month', now())) as lookups,
      exists (select 1 from pro_interest i where i.user_id = u.id) as wants_pro, u.subscription_status
    from users u order by u.last_sign_in desc limit 500`.catch(async () => sql<U[]>`
    select u.id, u.email, u.name, u.plan, u.contact_terms_at::text, u.created_at::text, u.last_sign_in::text, 0 as saved, 0 as lookups, false as wants_pro
    from users u order by u.last_sign_in desc limit 500`);
  return (
    <main className="page admin">
      <div className="admin-head">
        <h1>Users ({users.length})</h1>
        <div className="admin-nav"><a href="/admin">Verified figures</a></div>
      </div>
      <p className="disclaimer">Everyone who has signed in with Google; &ldquo;wants Pro&rdquo; = asked to be told when Pro opens. Pro unlocks owners&apos; phone numbers (after the user accepts the
        contact-use terms). Stripe sets Pro automatically when someone subscribes and back to Free when they cancel.</p>
      <div className="section">
        <h2>Billing</h2>
        {note && <p><b>{note}</b></p>}
        {!stripeOn ? <><p>Stripe isn&apos;t connected. Add <code>STRIPE_SECRET_KEY</code> in Vercel → Settings → Environment
            Variables (Production), redeploy, then come back here and press &ldquo;Set up Stripe&rdquo;.</p>
          <p className="disclaimer">Stripe settings the site can see: <code>{keyKind()}</code></p></>
          : <>
            <p>Stripe: <b>{liveMode() ? "live" : "test mode"}</b> · webhook {hooked ? "connected" : <b>not set up</b>} ·
              {" "}<b>{paying}</b> paying {paying === 1 ? "subscriber" : "subscribers"} (${(paying * 99).toLocaleString()}/month)</p>
            <p className="disclaimer">Stripe settings the site can see: <code>{keyKind()}</code></p>
            <form action={setupStripe}><button className="btn">{hooked ? "Re-check Stripe setup" : "Set up Stripe"}</button></form>
          </>}
      </div>
      {!users.length ? <p>No sign-ins yet.</p> : (
        <table>
          <thead><tr><th>User</th><th>Joined / last seen</th><th className="num">On radar</th><th className="num">Contact lookups this month</th><th>Plan</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name ?? "—"}<div className="disclaimer" style={{ margin: 0 }}>{u.email}</div></td>
                <td>{u.created_at.slice(0, 10)}<div className="disclaimer" style={{ margin: 0 }}>{u.last_sign_in.slice(0, 10)}</div></td>
                <td className="num">{u.saved}</td>
                <td className="num">{u.lookups}</td>
                <td>
                  <b>{u.plan === "unlimited" ? "Unlimited" : u.plan === "pro" ? "Pro" : "Free"}</b>{u.wants_pro && u.plan === "free" ? <span className="badge good"> wants Pro</span> : null}{u.subscription_status ? <span className="badge info"> Stripe: {u.subscription_status}</span> : null}{u.plan !== "free" && !u.contact_terms_at ? " · terms not accepted yet" : ""}
                  <div style={{ display: "flex", gap: 10 }}>
                    {(["free", "pro", "unlimited"] as const).filter((p) => p !== u.plan).map((p) => (
                      <form key={p} action={setPlan}><input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="plan" value={p} />
                        <button className="link-btn">{p === "free" ? "Set to Free" : p === "pro" ? "Make Pro" : "Make Unlimited"}</button></form>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
