import { SITE_URL } from "@/lib/site";
import { urlset, xml } from "@/lib/sitemap";
import { GUIDES } from "@/lib/guides";

// Site-wide pages. Each state's own pages (state, Top 100, counties, industries, industry-in-city) are in
// /sitemaps/state/<state>: building all 50 in one response took 109 s cold (Dec 29).
export function GET() {
  return xml(urlset(["deals", "research", "likely-to-sell", "value-my-business", "methodology", "ebitda-multiples", "pro", "guides",
    ...GUIDES.map((g) => `guides/${g.slug}`)]
    .map((p) => `${SITE_URL}/${p}`)));
}
