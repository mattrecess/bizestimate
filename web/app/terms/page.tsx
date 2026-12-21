import Footer from "@/components/Footer";
import Link from "next/link";

export const metadata = { title: "Terms & disclaimer | SeeBITDA" };

export default function Terms() {
  return (
    <>
      <main className="page">
        <h1>Terms &amp; disclaimer</h1>
        <div className="section">
          <h2>Estimates, not facts</h2>
          <p>Every revenue, EBITDA and payroll figure on SeeBITDA is a statistical estimate produced by a model.
            None of them are reported financials, and none were provided by the businesses listed. They can be
            substantially wrong. Do not rely on them for lending, investment, credit, employment, insurance or any
            other decision without independent verification.</p>
        </div>
        <div className="section">
          <h2>Where the data comes from</h2>
          <p>Business names, addresses, industry codes, reported jobs and loan details come from the U.S. Small
            Business Administration&apos;s public Paycheck Protection Program (PPP) loan data, released under the
            Freedom of Information Act. Businesses without a PPP loan, websites and some locations come from Overture
            Maps Foundation open data; those businesses show industry averages, not figures about them. Industry ratios come from U.S. Census Bureau data. Locations come from the
            Census geocoder. Loan data reflects 2020–2021 and may be out of date; a listed business may have
            moved, changed or closed. See <Link href="/methodology">how estimates work</Link>.</p>
        </div>
        <div className="section">
          <h2>SeeBITDA Pro subscriptions</h2>
          <p>Pro is $99 a month, billed in advance each month through Stripe until you cancel. You can cancel anytime
            from <Link href="/account">your account</Link>; Pro stays on until the end of the month you&apos;ve paid
            for, and partial months aren&apos;t refunded. If a payment fails, Stripe retries it for a short time before
            Pro ends. Prices may change with at least 30 days&apos; notice by email.</p>
        </div>
        <div className="section">
          <h2>Privacy</h2>
          <p>Sole proprietors, self-employed individuals and independent contractors are not listed, since their
            business address is often a home address.</p>
          <p>Contact details shown for a business are ones it publishes itself: on its own website, its map
            listing, or its federal motor-carrier registration. They load only when a visitor asks for them. A
            business can <Link href="/contact-request">ask for its contact details to be removed or corrected</Link>.
            Contact details must not be used for unsolicited bulk email, robocalls or texts, or anything that breaks
            the CAN-SPAM Act, the Telephone Consumer Protection Act or the National Do Not Call Registry rules.</p>
          <p>Owners&apos; direct contact details come from People Data Labs, a licensed data provider, and are shown
            to signed-in users; phone numbers, which may be personal cell phones, only to SeeBITDA Pro subscribers who
            agree to use them for one-to-one business outreach: no auto-dialing, robocalls or texts without consent,
            checking the National Do Not Call Registry before sales calls, honoring requests to stop, and no resale,
            sharing or bulk export. Anyone can <Link href="/contact-request">ask to have their details removed</Link>.</p>
          <p>If you sign in with Google, we receive your name, email address and profile photo from Google, and keep
            them with the businesses and searches you save, so your lists follow you between devices. We don&apos;t sell
            this, share it, or email you without asking. You can delete your account and lists at any time from the
            account menu.</p>
        </div>
        <div className="section">
          <h2>No warranty</h2>
          <p>The site is provided &quot;as is&quot;, without warranties of any kind. To the fullest extent permitted by
            law, SeeBITDA is not liable for any loss arising from use of the site or its estimates.</p>
        </div>
        <p className="disclaimer">Not affiliated with the SBA, the U.S. Census Bureau, or any listed business.</p>
      </main>
      <Footer />
    </>
  );
}
