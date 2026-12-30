"use client";
import { useEffect, useState } from "react";
import { openBillingPortal, startCheckout } from "@/lib/billing";
import { askSignIn } from "@/lib/saved";

// The buttons on /pro and /account: Upgrade (Stripe Checkout) or Manage billing (Stripe's portal).
// autoStart: back from signing in via "Upgrade", go straight on to checkout.
export default function ProButtons({ signedIn, pro, hasBilling, autoStart = false }:
  { signedIn: boolean; pro: boolean; hasBilling: boolean; autoStart?: boolean | "annual" }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function upgrade(billing: "monthly" | "annual" = "monthly") {
    if (!signedIn) { askSignIn({ upgrade: billing === "annual" ? "annual" : true }); return; }
    setBusy(true); setMsg(null);
    const r = await startCheckout(billing);
    if (r === "not-configured") setMsg("Pro checkout opens soon. Check back shortly.");
    else if (r !== "ok") setMsg(r);
    if (r !== "ok") setBusy(false);
  }
  async function manage() {
    setBusy(true); setMsg(null);
    const err = await openBillingPortal();
    if (err) { setMsg(err); setBusy(false); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoStart && signedIn && !pro) upgrade(autoStart === "annual" ? "annual" : "monthly"); }, []);

  return (
    <div className="pro-actions">
      {pro ? (hasBilling && <button type="button" className="btn" onClick={manage} disabled={busy}>
          {busy ? "Opening…" : "Manage billing"}</button>)
        : <>
          <button type="button" className="btn primary" onClick={() => upgrade("monthly")} disabled={busy}>
            {busy ? "Opening checkout…" : signedIn ? "Upgrade to Pro: $99/month" : "Sign in and upgrade: $99/month"}</button>
          <button type="button" className="btn" onClick={() => upgrade("annual")} disabled={busy}>
            $990/year <span className="muted">(2 months free)</span></button>
        </>}
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}
