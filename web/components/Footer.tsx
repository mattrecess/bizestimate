import Link from "next/link";
import { LAUNCHED, stateName, stateSlug } from "@/lib/states";

export default function Footer() {
  return (
    <footer className="foot">
      <span>Estimates from public government data (SBA, DOL, IRS) and Overture Maps. Not audited financials.</span>
      <nav><Link href="/value-my-business">What&apos;s my business worth?</Link><Link href="/likely-to-sell">Likely to sell</Link><Link href="/deals">Recent deals</Link><Link href="/research">Private Business Index</Link><Link href="/ebitda-multiples">EBITDA multiples</Link><Link href="/guides">Guides</Link><Link href="/pro">SeeBITDA Pro</Link><Link href="/methodology">Methodology</Link><Link href="/terms">Terms &amp; disclaimer</Link><Link href="/contact-request">Remove or correct a listing</Link></nav>
      {/* Each state's industry pages: one click from every page, for visitors and crawlers. */}
      <nav aria-label="Browse by state"><span>Browse by state:</span>{[...LAUNCHED].sort((a, b) => stateName(a).localeCompare(stateName(b)))
        .map((c) => <Link key={c} href={`/${stateSlug(c)}`}>{stateName(c)}</Link>)}</nav>
    </footer>
  );
}
