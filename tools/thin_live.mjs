// After the thin-page rule: sitemap size and robots on sample company pages from a few city lists. Counts only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const idx = await (await fetch(`${SITE}/sitemap.xml?t=${Date.now()}`)).text();
const children = (idx.match(/<loc>[^<]*\/sitemaps\/\d+<\/loc>/g) || []).length;
console.log(`sitemap index: ${children} company sitemaps (about ${children * 25}k pages)`);
const last = await fetch(`${SITE}/sitemaps/${children - 1}`); const lb = await last.text();
console.log(`last child: ${last.status}, ${(lb.match(/<loc>/g) || []).length} urls`);
let indexable = 0, noindex = 0;
for (const bbox of ["-104.84,41.12,-104.78,41.16", "-95.45,29.7,-95.3,29.8", "-118.27,34.03,-118.22,34.07"]) {
  const j = await (await fetch(`${SITE}/api/businesses?bbox=${bbox}&sort=revenue_asc`)).json();
  for (const r of (j.results || j.businesses || j.rows || []).slice(0, 15)) {
    const b = await (await fetch(`${SITE}/business/${r.id}`)).text();
    /<meta name="robots" content="noindex/.test(b) ? noindex++ : indexable++;
  }
}
console.log(`smallest businesses in Cheyenne, Houston, Los Angeles: ${indexable} indexable, ${noindex} noindex`);
