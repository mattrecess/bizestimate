import { SITE_URL } from "@/lib/site";
import { urlset, xml } from "@/lib/sitemap";
import { allIndustryCities, slug } from "@/lib/landing";
import { stateBySlug, stateSlug } from "@/lib/states";
import { top100Published } from "@/lib/top100";
import { counties } from "@/lib/counties";

export const dynamic = "force-dynamic";   // reads cached state summaries; the CDN keeps the response a day
export const maxDuration = 60;

// One state's pages: the state page, Top 100, counties, industries and industry-in-a-city pages.
export async function GET(_: Request, { params }: { params: Promise<{ st: string }> }) {
  const st = stateBySlug((await params).st);
  if (!st) return new Response("Not found", { status: 404 });
  const home = `${SITE_URL}/${stateSlug(st)}`;
  const [top, cs, inds] = await Promise.all([top100Published(st).catch(() => false), counties(st).catch(() => []),
    allIndustryCities(st).catch(() => [])]);
  const urls = [home];
  if (top) urls.push(`${home}/top-100`);
  for (const c of cs) urls.push(`${home}/county/${c.slug}`);
  for (const { ind, indexCities } of inds) {
    urls.push(`${home}/${slug(ind.label)}`);
    for (const city of indexCities) urls.push(`${home}/${slug(ind.label)}/${slug(city)}`);
  }
  return xml(urlset(urls));
}
