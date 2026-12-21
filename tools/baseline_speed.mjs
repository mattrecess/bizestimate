// Speed baseline: server response times (time to first byte) for key pages and APIs, 6 tries each,
// median and worst. Public URLs only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const urls = [
  "/", "/business/1316278", "/business/5316881", "/oklahoma", "/search?q=construction",
  "/api/points?bbox=-97.7,35.3,-97.3,35.6", "/api/businesses?bbox=-97.7,35.3,-97.3,35.6",
  "/api/businesses?bbox=-103,33.6,-94.4,37.1", "/api/businesses/count?bbox=-103,33.6,-94.4,37.1", "/api/businesses?q=smith", "/sitemap.xml", "/sitemaps/0",
];
for (const u of urls) {
  const t = [];
  let status = 0;
  for (let i = 0; i < 6; i++) {
    const s = performance.now();
    const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-baseline" } });
    status = r.status;
    await r.arrayBuffer();
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  console.log(`${u.padEnd(90)} ${status}  median ${Math.round(t[2])} ms  worst ${Math.round(t[5])} ms`);
}
