import { sql } from "@/lib/db";
import { isThin, RECORD_SOURCES } from "@/lib/thin";
import Footer from "@/components/Footer";
import { notFound } from "next/navigation";
import { getBusinessRow, getProfile } from "@/lib/business";
import { money } from "@/lib/format";
import BusinessProfile from "@/components/BusinessProfile";
import { SITE_URL } from "@/lib/site";
import { businessFacts, displayName } from "@/lib/seo";
import { isLaunched } from "@/lib/states";

// Rendered on first visit and kept a day (figures change only with the overnight load), so search
// engines crawling thousands of these don't each cost a round of database queries.
export const revalidate = 86400;
// None built ahead of time; each page is rendered on its first visit and then served from cache.
export async function generateStaticParams() { return []; }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const b = await getBusinessRow(id);
  if (!b) return { title: "Not found" };
  // The company's own description (read from its website) and whether anything specific is known about it.
  const [x] = await sql<{ about: string | null; sources: string[]; has_phone: boolean }[]>`
    select (select s.data ->> 'summary' from business_sources s join businesses bb on bb.biz_key = s.biz_key
              where bb.id = ${id} and s.source = 'website_offering') as about,
           array(select s.source from business_sources s join businesses bb on bb.biz_key = s.biz_key
              where bb.id = ${id} and s.source in ${sql(RECORD_SOURCES)}) as sources,
           -- whether a phone is listed (the number itself is Pro-only and never leaves this query)
           exists (select 1 from businesses bb where bb.id = ${id}
              and (coalesce(to_jsonb(bb) ->> 'phone', '') <> '' or coalesce(to_jsonb(bb) ->> 'site_phone', '') <> '')) as has_phone`
    .catch(() => [{ about: null, sources: null, has_phone: false }]);
  // On a failed lookup the page stays indexable, as before.
  const thin = x?.sources ? isThin({ ...b, phone: x.has_phone ? "yes" : null, sources: x.sources.map((source) => ({ source })) }) : false;
  const about = x?.about ? x.about.replace(/\s+/g, " ").trim() : null;
  const where = [b.city, b.state || "OK"].filter(Boolean).join(", ");
  const name = displayName(b.name);
  // Titles lead with what people search for: who owns it, what it makes, what it's worth.
  return {
    title: b.owner_name ? `${name} (${where}): owner ${b.owner_name}, revenue & value | SeeBITDA`
      : `${name} (${where}): owner, revenue & value | SeeBITDA`,
    description: about
      ? `${about.length > 150 ? about.slice(0, 147).replace(/\s+\S*$/, "") + "…" : about} ${b.owner_name ? `Owned by ${b.owner_name}. ` : ""}Estimated revenue ${money(b.est_revenue_mid)}.`
      : `${b.owner_name ? `${name} is owned by ${b.owner_name}. ` : ""}${b.industry ?? "Business"} in ${where} with estimated ` +
        `revenue of ${money(b.est_revenue_mid)} and EBITDA of ${money(b.est_ebitda_mid)}, from public records. Owner, value, employees and history.`,
    // Thin pages (lib/thin.ts) stay out of search engines until something specific about the company is known.
    // So do pilot states' pages until the state is launched (lib/states.ts, docs/multistate.md).
    ...(thin || !isLaunched(b.state) ? { robots: { index: false, follow: true } } : {}),
    // A branch location's page points search engines at its company's page, so the company's name
    // ranks as one page rather than several near-copies competing with each other.
    alternates: { canonical: `/business/${b.est_method === "branch" && b.parent_id ? b.parent_id : b.id}` },
  };
}

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const b = await getProfile((await params).id);
  if (!b) notFound();
  const facts = businessFacts(b);
  // Structured data: the business (with its owner) and the questions this page answers.
  const ld = [{
    "@context": "https://schema.org", "@type": "LocalBusiness", name: facts.name, url: `${SITE_URL}/business/${b.id}`,
    ...(b.website ? { sameAs: [b.website] } : {}),
    address: { "@type": "PostalAddress", ...(b.address ? { streetAddress: b.address } : {}), addressLocality: b.city,
      addressRegion: b.state || "OK", postalCode: b.zip, addressCountry: "US" },
    ...(b.lat != null && b.geo_precision !== "zip" ? { geo: { "@type": "GeoCoordinates", latitude: Number(b.lat), longitude: Number(b.lon) } } : {}),
    ...(b.owner_name ? { employee: { "@type": "Person", name: b.owner_name, jobTitle: b.owner_title || "Owner" } } : {}),
    description: facts.summary,
  }, {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: facts.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  }];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <main className="page">
        <BusinessProfile b={b} />
        <section className="bp-about" aria-labelledby="about-h">
          <h2 id="about-h">About {facts.name}</h2>
          <p>{facts.summary}</p>
          <h2>Common questions</h2>
          <dl>
            {facts.faq.map((f) => (<div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>))}
          </dl>
        </section>
      </main>
      <Footer />
    </>
  );
}
