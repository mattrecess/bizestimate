// How many landing pages the pages sitemap lists, by depth. Counts only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const b = await (await fetch(`${SITE}/sitemaps/pages?t=${Date.now()}`)).text();
const locs = [...b.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.split("/").filter(Boolean).length);
const c = {}; for (const d of locs) c[d] = (c[d] || 0) + 1;
console.log(`pages sitemap: ${locs.length} urls; by depth: state ${c[1] || 0}, industry or top-100 ${c[2] || 0}, industry-in-city ${c[3] || 0}`);
