import { NextRequest, NextResponse } from "next/server";
import { currentUser, safeNext } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isPro } from "@/lib/plan";
import { SITE_URL } from "@/lib/site";
import { billingTables, ensureWebhook, proPriceId, stripe, stripeConfigured, type Billing } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// Starts Stripe Checkout for Pro ($99/month, or $990/year with {billing: "annual"}) and returns its URL. 401 when signed out (the page asks
// the visitor to sign in first); {notConfigured} until STRIPE_SECRET_KEY is set in Vercel.
export async function POST(req: NextRequest) {
  if (!stripeConfigured()) return NextResponse.json({ notConfigured: true }, { status: 503 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({})) as { next?: string; billing?: string };
  const back = safeNext(body.next ?? "/");
  const billing: Billing = body.billing === "annual" ? "annual" : "monthly";
  if (isPro(user.plan)) return NextResponse.json({ url: `${SITE_URL}/account` });
  try {
    await billingTables();
    try { await ensureWebhook(); } catch (e) { console.error("stripe webhook setup", e); }
    const [row] = await sql<{ stripe_customer_id: string | null }[]>`select stripe_customer_id from users where id = ${user.id}`;
    let customer = row?.stripe_customer_id ?? null;
    // A customer saved in test mode doesn't exist once the live key is in (and vice versa): make a new one.
    if (customer) customer = await stripe<{ id: string; deleted?: boolean }>("GET", `customers/${customer}`)
      .then((c) => (c.deleted ? null : c.id)).catch(() => null);
    if (!customer) {
      const c = await stripe<{ id: string }>("POST", "customers", { email: user.email, name: user.name ?? undefined,
        "metadata[user_id]": user.id });
      customer = c.id;
      await sql`update users set stripe_customer_id = ${customer} where id = ${user.id}`;
    }
    const s = await stripe<{ url: string }>("POST", "checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      "line_items[0][price]": await proPriceId(billing),
      "line_items[0][quantity]": 1,
      "subscription_data[metadata][user_id]": user.id,
      "metadata[user_id]": user.id,
      "metadata[billing]": billing,
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      success_url: `${SITE_URL}/api/stripe/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE_URL}${back}`,
    });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    console.error("stripe checkout", e);
    return NextResponse.json({ error: "Checkout is unavailable right now. Please try again shortly." }, { status: 502 });
  }
}
