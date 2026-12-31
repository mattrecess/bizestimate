"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { account, askSignIn, signInAvailable } from "@/lib/saved";

// Invites signed-out visitors to sign in with Google once they've spent 60 seconds on the site (counted across
// pages in this browser session). "Maybe later", the close button, Escape or a click outside hides it for 7 days.
const DELAY_MS = 60_000;
const LATER_DAYS = 7;
const STARTED = "bizestimate:visit-start";       // sessionStorage: when this visit began
const LATER = "bizestimate:welcome-later";       // localStorage: when the visitor last said "later"
const SKIP = ["/account", "/admin", "/signin-error", "/radar", "/saved"];

export function laterWelcome() {
  try { localStorage.setItem(LATER, String(Date.now())); } catch { /* storage off */ }
}

function snoozed() {
  try { return Date.now() - Number(localStorage.getItem(LATER) || 0) < LATER_DAYS * 86400_000; } catch { return true; }
}

export default function WelcomeTimer() {
  const path = usePathname();
  useEffect(() => {
    if (SKIP.some((p) => path.startsWith(p)) || snoozed()) return;
    let start: number;
    try {
      start = Number(sessionStorage.getItem(STARTED)) || Date.now();
      sessionStorage.setItem(STARTED, String(start));
    } catch { return; }
    const t = setTimeout(() => {
      // Signed in by now, sign-in not set up, another dialog open, or snoozed in another tab: stay quiet.
      if (account() || !signInAvailable() || snoozed() || document.querySelector(".signin-backdrop")) return;
      laterWelcome();   // shown once per week at most, however it's closed (signing in included)
      askSignIn({ welcome: true });
    }, Math.max(0, start + DELAY_MS - Date.now()));
    return () => clearTimeout(t);
  }, [path]);
  return null;
}
