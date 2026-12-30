"use client";
import { askSignIn } from "./saved";

// Client side of the Pro checkout: signs the visitor in first, then sends them to Stripe.
// Returns "not-configured" until Stripe is set up (the caller then offers "Notify me").
export async function startCheckout(billing: "monthly" | "annual" = "monthly"): Promise<"ok" | "not-configured" | string> {
  const next = window.location.pathname + window.location.search;
  const r = await fetch("/api/stripe/checkout", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ next, billing }) }).catch(() => null);
  if (!r) return "Couldn't reach the server. Please try again.";
  if (r.status === 401) { askSignIn({ upgrade: billing === "annual" ? "annual" : true }); return "ok"; }
  const j = await r.json().catch(() => ({})) as { url?: string; notConfigured?: boolean; error?: string };
  if (j.notConfigured) return "not-configured";
  if (j.url) { window.location.href = j.url; return "ok"; }
  return j.error ?? "Checkout is unavailable right now.";
}

export async function openBillingPortal(): Promise<string | null> {
  const r = await fetch("/api/stripe/portal", { method: "POST" }).catch(() => null);
  const j = await r?.json().catch(() => ({})) as { url?: string; error?: string } | undefined;
  if (j?.url) { window.location.href = j.url; return null; }
  return j?.error ?? "Billing is unavailable right now.";
}
