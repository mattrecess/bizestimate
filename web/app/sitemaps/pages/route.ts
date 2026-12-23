import { SITE_URL } from "@/lib/site";
import { urlset, xml } from "@/lib/sitemap";
import { allIndustryCities, slug } from "@/lib/landing";
import { LAUNCHED, stateSlug } from "@/lib/states";
import { top100Published } from "@/lib/top100";

export const dynamic = "force-dynamic";   // reads the database; the CDN caches it a day (sitemap.ts)

// Each launched state's page, its industry pages and industry-in-a-city pages.
export async function GET() {
  const urls = [`${SITE_URL}/deals`, `${SITE_URL}/likely-to-sell`, `${SITE_URL}/value-my-business`, `${SITE_URL}/methodology`];
  if (await top100Published().catch(() => false)) urls.push(`${SITE_URL}/oklahoma/top-100`);
  for (const st of LAUNCHED) {
    const home = `${SITE_URL}/${stateSlug(st)}`;
    urls.push(home);
    for (const { ind, cities } of await allIndustryCities(st)) {
      urls.push(`${home}/${slug(ind.label)}`);
      for (const city of cities) urls.push(`${home}/${slug(ind.label)}/${slug(city)}`);
    }
  }
  return xml(urlset(urls));
}
