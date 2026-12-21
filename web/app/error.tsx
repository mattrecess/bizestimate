"use client";
import { useEffect } from "react";
import { handleCrash } from "@/lib/crash";

// A page crashed in the browser: say so plainly, offer a reload, and report the error (lib/crash.ts).
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { handleCrash(error); }, [error]);
  return (
    <main className="page" style={{ textAlign: "center", padding: "80px 16px" }}>
      <h1>Something went wrong on this page</h1>
      <p className="muted">It&rsquo;s been reported. Reloading usually fixes it.</p>
      <p style={{ display: "flex", gap: 12, justifyContent: "center" }}>
        <button className="btn primary" onClick={() => window.location.reload()}>Reload</button>
        <button className="btn" onClick={() => reset()}>Try again</button>
      </p>
    </main>
  );
}
