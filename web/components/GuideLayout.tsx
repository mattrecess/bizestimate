import Link from "next/link";
import Footer from "@/components/Footer";
import { GUIDES, type Guide } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";

// The frame every guide shares: breadcrumbs, title, date, Article structured data, and links to the other guides.
export default function GuideLayout({ g, children }: { g: Guide; children: React.ReactNode }) {
  const url = `${SITE_URL}/guides/${g.slug}`;
  const ld = [{
    "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.description, url,
    datePublished: g.published, dateModified: g.published,
    author: { "@type": "Organization", name: "SeeBITDA", url: SITE_URL },
    publisher: { "@type": "Organization", name: "SeeBITDA", url: SITE_URL },
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Guides", item: `${SITE_URL}/guides` },
      { "@type": "ListItem", position: 2, name: g.title, item: url },
    ],
  }];
  const date = new Date(`${g.published}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const others = GUIDES.filter((x) => x.slug !== g.slug);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <main className="page guide">
        <nav className="crumbs" aria-label="Breadcrumb"><Link href="/guides">Guides</Link></nav>
        <h1>{g.title}</h1>
        <p className="muted guide-date">SeeBITDA · {date}</p>
        {children}
        {others.length > 0 && (
          <div className="section">
            <h2>More guides</h2>
            <ul>{others.map((o) => <li key={o.slug}><Link href={`/guides/${o.slug}`}>{o.title}</Link></li>)}</ul>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

export const guideMetadata = (g: Guide) => ({
  title: `${g.title} | SeeBITDA`,
  description: g.description,
  alternates: { canonical: `/guides/${g.slug}` },
  openGraph: { title: g.title, description: g.description, type: "article", url: `/guides/${g.slug}` },
});
