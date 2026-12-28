import { SITE_URL } from "@/lib/site";
import { urlset, xml } from "@/lib/sitemap";
import { allIndustryCities, slug } from "@/lib/landing";
import { LAUNCHED, stateSlug } from "@/lib/states";
import { top100Published } from "@/lib/top100";
import { counties } from "@/lib/counties";

export const dynamic = "force-dynamic";   // reads the database; the CDN caches it a day (sitemap.ts)

// Each launched state's page, its industry pages and industry-in-a-city pages.
export async function GET() {
  const urls = [`${SITE_URL}/deals`, `${SITE_URL}/research`, `${SITE_URL}/likely-to-sell`, `${SITE_URL}/value-my-business`, `${SITE_URL}/methodology`, `${SITE_URL}/ebitda-multiples`];
  for (const st of LAUNCHED) {
    const home = `${SITE_URL}/${stateSlug(st)}`;
    urls.push(home);
    if (await top100Published(st).catch(() => false)) urls.push(`${home}/top-100`);
    for (const c of await counties(st).catch(() => [])) urls.push(`${home}/county/${c.slug}`);
    for (const { ind, indexCities: cities } of await allIndustryCities(st)) {
      urls.push(`${home}/${slug(ind.label)}`);
      for (const city of cities) urls.push(`${home}/${slug(ind.label)}/${slug(city)}`);
    }
  }
  return xml(urlset(urls));
}
