"use client";
import { askSignIn } from "@/lib/saved";

// "See the full list": signs the visitor in first, then offers Pro (UpgradePrompt).
export default function UpgradeButton({ signedIn }: { signedIn: boolean }) {
  return (
    <button type="button" className="btn primary" onClick={() => {
      if (!signedIn) { askSignIn({ table: true }); return; }
      window.dispatchEvent(new CustomEvent("upgrade-needed", { detail: { used: 0, limit: 0, price: "$99", kind: "table-rows" } }));
    }}>{signedIn ? "Upgrade to Pro to see all 100" : "Sign in to see more"}</button>
  );
}
