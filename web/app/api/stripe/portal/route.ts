import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { billingTables, portalConfiguration, stripe, stripeConfigured } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// "Manage billing": Stripe's customer portal (cancel, change card, invoices).
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!stripeConfigured()) return NextResponse.json({ error: "Billing isn't set up yet." }, { status: 503 });
  await billingTables();
  const [row] = await sql<{ stripe_customer_id: string | null }[]>`select stripe_customer_id from users where id = ${user.id}`;
  if (!row?.stripe_customer_id) return NextResponse.json({ error: "No billing account yet." }, { status: 404 });
  try {
    const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", { customer: row.stripe_customer_id,
      configuration: await portalConfiguration(), return_url: `${SITE_URL}/account` });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    console.error("stripe portal", e);
    return NextResponse.json({ error: "Billing is unavailable right now. Please try again shortly." }, { status: 502 });
  }
}
