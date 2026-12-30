import Link from "next/link";
import GuideLayout, { guideMetadata } from "@/components/GuideLayout";
import { guide } from "@/lib/guides";

const g = guide("find-off-market-businesses");
export const metadata = guideMetadata(g);

export default function Article() {
  return (
    <GuideLayout g={g}>
      <p className="lede">
        Listing sites show a small slice of the businesses that change hands. Many owners sell to someone who simply
        asked first: a competitor, a customer, an employee, or a buyer who wrote them a letter. Here&apos;s how buyers
        find those businesses before they&apos;re listed, step by step.
      </p>

      <div className="section">
        <h2>1. Write down your buy box</h2>
        <p>Before you look at a single company, decide what you&apos;re looking for. A tight buy box makes every later
          step faster, and it makes your outreach believable.</p>
        <ul>
          <li><b>Industry:</b> one to three related industries, ideally ones you understand or can learn fast.</li>
          <li><b>Location:</b> a metro area or a radius you can drive to. Owners trust local buyers more.</li>
          <li><b>Size:</b> a revenue or earnings range you can finance. If you&apos;re using an SBA 7(a) loan, the maximum
            loan is $5 million, which caps the price for most first-time buyers.</li>
          <li><b>Deal-breakers:</b> for example, one customer over 30% of sales, or an owner who does all the selling.</li>
        </ul>
      </div>

      <div className="section">
        <h2>2. Build the full list of companies</h2>
        <p>Next, list every company that fits your industry and location, not just the ones that advertise. Sources that
          work:</p>
        <ul>
          <li><b>State business filings:</b> the official record of every registered company, usually with the
            formation date and the officers or registered agent.</li>
          <li><b>Licensing boards:</b> contractors, dentists, funeral homes, insurance agencies and many trades must be
            licensed, and the license lists are public.</li>
          <li><b>Trade associations and member directories.</b></li>
          <li><b>Maps and local search:</b> good for spotting operating locations, weak on size and ownership.</li>
          <li><b>SeeBITDA:</b> <Link href="/">the map</Link> lists private companies in all 50 states with estimated
            revenue, EBITDA and value, filterable by industry, city and size.</li>
        </ul>
        <p>A typical buy box in a mid-size metro area produces anywhere from a few dozen to a few hundred companies.</p>
      </div>

      <div className="section">
        <h2>3. Rank them by signs of a sale</h2>
        <p>You can&apos;t ask hundreds of owners at once, so start with the ones most likely to say yes. The strongest
          public signs:</p>
        <ul>
          <li><b>Years in business:</b> companies 25 or more years old are far more likely to have an owner nearing
            retirement.</li>
          <li><b>The founder still runs it:</b> after 20+ years, the founder is often the succession plan.</li>
          <li><b>No family successor:</b> no one with the owner&apos;s surname on the team or the website.</li>
          <li><b>Shrinking headcount:</b> fewer employees year over year, visible in retirement-plan filings, can mean an
            owner winding down.</li>
          <li><b>No recent investment:</b> a company that was just bought by private equity isn&apos;t selling again
            soon.</li>
        </ul>
        <p>SeeBITDA scores every company on these signs. Right now 55,857 private businesses score high enough to appear
          on <Link href="/likely-to-sell">Likely to sell</Link>, and about 45,000 of them have estimated revenue over
          $1 million. See <Link href="/guides/industries-likely-to-sell">which industries have the most</Link>.</p>
      </div>

      <div className="section">
        <h2>4. Find the owner</h2>
        <p>Write to the owner, not to &quot;info@&quot;. Ways to find who that is:</p>
        <ul>
          <li>The officers listed on the state business filing.</li>
          <li>The company website&apos;s About or Team page.</li>
          <li>Professional license records, which name the license holder.</li>
          <li>Retirement-plan filings, which name the person who signs for the company.</li>
          <li>On a SeeBITDA company page, the owner is shown where it&apos;s known, and you can search the web for the
            owner from the page.</li>
        </ul>
      </div>

      <div className="section">
        <h2>5. Reach out the right way</h2>
        <p>Most owners aren&apos;t actively selling, so the goal of the first message is a conversation, not a deal.</p>
        <ul>
          <li><b>Say who you are and why them:</b> &quot;I&apos;m a buyer, not a broker. I&apos;m looking to buy and run one
            [industry] company in [area], and yours has the kind of reputation I&apos;d want to keep.&quot;</li>
          <li><b>Use more than one channel:</b> a short letter by mail stands out; follow with an email and a phone
            call.</li>
          <li><b>Expect a low reply rate and plan for volume.</b> Replies in the low single digits per hundred letters are
            common, so the list in step 2 matters.</li>
          <li><b>Follow up for months, politely.</b> &quot;Not now&quot; often becomes &quot;let&apos;s talk&quot; a
            year later, after a health scare, a bad year or a partner leaving.</li>
        </ul>
        <div className="disclaimer" style={{ padding: "12px 16px" }}>
          <b>Sample letter:</b> Dear [owner], I&apos;m [name], and I live in [city]. I&apos;m looking to buy one
          well-run [industry] business in the area and run it myself for the long term. [Company] came up again and
          again when I asked around. If you&apos;ve ever thought about what happens to the business when you step back,
          I&apos;d welcome a confidential conversation, with no pressure and no brokers. [phone] · [email]
        </div>
      </div>

      <div className="section">
        <h2>6. Do a first valuation before you talk price</h2>
        <p>When an owner is open to talking, ask for three years of tax returns and profit-and-loss statements, and work
          out earnings yourself. Smaller businesses are usually priced on seller&apos;s discretionary earnings (profit
          plus the owner&apos;s pay); larger ones on EBITDA. See typical{" "}
          <Link href="/ebitda-multiples">EBITDA multiples by industry</Link>, or get a quick estimate with{" "}
          <Link href="/value-my-business">the valuation calculator</Link>.</p>
      </div>

      <div className="section">
        <h2>7. Keep a pipeline</h2>
        <p>Off-market buying is a numbers game played over months. Track every company in a simple sheet (contacted,
          replied, met, next follow-up), keep adding new companies to the top of the list, and treat every &quot;not
          yet&quot; as a future lead.</p>
      </div>

      <div className="section">
        <h2>Start your list</h2>
        <p>Open <Link href="/likely-to-sell">Likely to sell</Link>, pick your industry and city, and you&apos;ll have
          your first ranked list in a minute, with estimated revenue, value and the signals behind each company&apos;s
          score.</p>
      </div>
    </GuideLayout>
  );
}
