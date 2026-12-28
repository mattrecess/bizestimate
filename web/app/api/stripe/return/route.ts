import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/site";
import { billingTables, stripe, syncSubscription } from "@/lib/stripe";

export const dynamic = "force-dynamic";

// Back from Stripe Checkout: turn Pro on right away (the webhook does the same, possibly a moment later).
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("session_id") ?? "";
  const user = await currentUser();
  if (user && /^cs_[A-Za-z0-9_]+$/.test(id)) {
    try {
      await billingTables();
      const s = await stripe<{ client_reference_id: string | null; subscription: string | null; status: string }>("GET", `checkout/sessions/${id}`);
      if (s.client_reference_id === String(user.id) && s.subscription) await syncSubscription(s.subscription, user.id);
    } catch (e) { console.error("stripe return", e); }
  }
  const res = NextResponse.redirect(`${SITE_URL}/account?welcome=1`, 303);
  res.cookies.set("conv", "pro", { path: "/", maxAge: 600, sameSite: "lax", secure: true });   // Google Ads conversion (AdsTag)
  return res;
}
