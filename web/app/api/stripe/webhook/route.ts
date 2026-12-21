import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { applySubscription, billingTables, syncSubscription, verifySignature, webhookSecret } from "@/lib/stripe";

export const dynamic = "force-dynamic";

type Event = { id: string; type: string; data: { object: Record<string, unknown> } };

// Stripe → site: keeps users.plan in step with the subscription (signed with the endpoint's secret).
export async function POST(req: NextRequest) {
  const payload = await req.text();
  await billingTables();
  const secret = await webhookSecret();
  if (!secret || !verifySignature(payload, req.headers.get("stripe-signature"), secret))
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  const ev = JSON.parse(payload) as Event;
  const fresh = await sql`insert into stripe_events (id, type) values (${ev.id}, ${ev.type}) on conflict do nothing returning id`;
  if (!fresh.length) return NextResponse.json({ ok: true, duplicate: true });
  const o = ev.data.object;
  try {
    if (ev.type === "checkout.session.completed" && typeof o.subscription === "string") {
      await syncSubscription(o.subscription, (o.client_reference_id as string | null) ?? null);
    } else if (ev.type.startsWith("customer.subscription.")) {
      await applySubscription(o as Parameters<typeof applySubscription>[0]);
    } else if ((ev.type === "invoice.paid" || ev.type === "invoice.payment_failed")) {
      const sub = (o.subscription as string | null) ?? ((o.parent as { subscription_details?: { subscription?: string } } | null)?.subscription_details?.subscription ?? null);
      if (sub) await syncSubscription(sub);
    }
  } catch (e) {
    await sql`delete from stripe_events where id = ${ev.id}`;   // let Stripe retry
    console.error("stripe webhook", ev.type, e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
