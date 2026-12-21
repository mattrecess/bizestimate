"use client";
import { useEffect } from "react";
import { handleCrash } from "@/lib/crash";

// The whole app (layout included) crashed in the browser: a bare page with a reload button, and the error
// reported (lib/crash.ts). This replaces Next.js's "Application error: a client-side exception" screen.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { handleCrash(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "80px 16px", background: "#f5f6fa", color: "#1a1d29" }}>
        <h1 style={{ fontSize: 22 }}>Something went wrong</h1>
        <p style={{ color: "#5b6070" }}>It&rsquo;s been reported. Reloading usually fixes it.</p>
        <button onClick={() => window.location.reload()} style={{ padding: "10px 18px", borderRadius: 8, border: "1px solid #c9ccd6", background: "#fff", cursor: "pointer", fontSize: 15 }}>
          Reload
        </button>
      </body>
    </html>
  );
}
