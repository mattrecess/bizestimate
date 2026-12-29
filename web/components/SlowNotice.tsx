"use client";
import { useEffect, useState } from "react";

// Shown while a page loads. After 5 seconds, a "right back" note with a joke, so a slow moment reads as a hiccup.
const JOKES = [
  "Why did the spreadsheet go to therapy? Too many unresolved cells.",
  "Our database is doing some heavy lifting. It skipped leg day, so this may take a second.",
  "An accountant's favorite dance? The balance sheet shuffle.",
  "Why don't business owners play hide and seek? Good EBITDA is hard to hide.",
  "We asked the server to hurry. It said it's working on its margins.",
  "What's a private equity firm's favorite exercise? Leveraged lunges.",
  "Why was the balance sheet so calm? It had everything in equity.",
  "Our numbers are being crunched. Gently. They're sensitive.",
  "A valuation walks into a bar. The bartender says, 'What'll it be?' It says, 'Depends on the multiple.'",
  "Why did the startup cross the road? To pivot.",
];

export default function SlowNotice() {
  const [slow, setSlow] = useState(false);
  const [joke] = useState(() => JOKES[Math.floor(Math.random() * JOKES.length)]);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="page slow-notice" aria-live="polite" aria-busy="true">
      {!slow ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="slow-card">
          <h2>We&apos;ll be right back shortly</h2>
          <p>This page is taking longer than usual. It should appear any moment; if not, refresh in a minute.</p>
          <p className="slow-joke">While you wait: {joke}</p>
        </div>
      )}
    </main>
  );
}
