// New SEO pieces live: county pages, research index, company page breadcrumbs, state filing card, freshness, claim form.
// Statuses, timings and counts only (no names).
const SITE = process.env.SITE || "https://www.seebitda.com";
const get = async (p) => { const s = performance.now(); const r = await fetch(`${SITE}${p}`); const b = await r.text(); return { r, b, ms: Math.round(performance.now() - s) }; };
for (const st of ["new-york", "texas", "oklahoma"]) {
  const { r, b, ms } = await get(`/${st}`);
  const links = [...new Set([...b.matchAll(new RegExp(`href="(/${st}/county/[^"]+)"`, "g"))].map((m) => m[1]))];
  console.log(`${st} state page ${r.status} ${ms} ms: ${links.length} county links`);
  if (links[0]) {
    const c = await get(links[0]);
    console.log(`  ${links[0]}: ${c.r.status} ${c.ms} ms, ${(c.b.match(/href="\/business\/\d+"/g) || []).length} company links, robots ${(c.b.match(/name="robots" content="([^"]+)"/) || [])[1] || "indexable"}`);
  }
}
const rs = await get("/research"); const rs2 = await get("/research");
console.log(`/research ${rs.r.status} ${rs.ms} ms then ${rs2.ms} ms; state rows ${(rs.b.match(/<tr/g) || []).length}; Dataset ld ${rs.b.includes('"Dataset"')}`);
let shown = 0, crumbs = 0, fresh = 0, n = 0;
for (const bbox of ["-74.02,40.70,-73.97,40.76", "-80.25,25.75,-80.18,25.82", "-75.2,39.94,-75.14,39.97"]) {
  const j = await (await fetch(`${SITE}/api/businesses?bbox=${bbox}&sort=revenue_desc`)).json();
  for (const x of (j.results || j.businesses || j.rows || []).slice(0, 6)) {
    const { b } = await get(`/business/${x.id}`); n++;
    shown += b.includes("State business registration"); crumbs += b.includes('"BreadcrumbList"'); fresh += b.includes("Public records last checked");
  }
}
console.log(`company pages (NY, Miami, Philadelphia): ${n} checked, filing card ${shown}, breadcrumbs ${crumbs}, last-checked date ${fresh}`);
const cl = await get("/correct?business=1289747");
console.log(`claim page ${cl.r.status}: title claim ${cl.b.includes("Claim your business")}, founded field ${cl.b.includes('name="founded"')}`);
const pg = await get(`/sitemaps/pages?t=${Date.now()}`);
console.log(`pages sitemap: ${(pg.b.match(/<loc>/g) || []).length} urls, county ${(pg.b.match(/\/county\//g) || []).length}, research ${pg.b.includes("/research")}`);
