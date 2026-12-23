// After a state launch: are Kansas and Arkansas businesses on the map, in search and the sitemap, and their pages
// indexable? Plus response times. Public URLs only; prints counts, names and timings.
const SITE = process.env.SITE || "https://www.seebitda.com";
const get = async (u) => { const s = performance.now(); const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-launch-check" } }); const b = await r.text(); return { status: r.status, body: b, ms: Math.round(performance.now() - s) }; };
const cities = { TX: ["Houston", "-95.45,29.7,-95.3,29.8"], TXD: ["Dallas", "-96.85,32.75,-96.75,32.82"], TXA: ["Austin", "-97.78,30.25,-97.7,30.3"] };
for (const [st, [city, bbox]] of Object.entries(cities)) {
  await get(`/api/points?bbox=${bbox}`); const pts = await get(`/api/points?bbox=${bbox}`); const okc = await get("/api/points?bbox=-97.7,35.3,-97.3,35.6"); console.log(`  (Oklahoma City points for comparison: ${okc.ms} ms, ${okc.body.length} bytes)`);
  const list = await get(`/api/businesses?bbox=${bbox}`);
  let rows = []; try { const j = JSON.parse(list.body); rows = j.results || j.businesses || j.rows || j.items || (Array.isArray(j) ? j : []); } catch {}
  console.log(`${st} ${city}: points ${pts.status} ${pts.ms} ms (${pts.body.length} bytes); list ${list.status} ${list.ms} ms, ${rows.length} rows`);
  const first = rows[0];
  if (first?.id) {
    const page = await get(`/business/${first.id}`);
    const robots = (page.body.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "(none: indexable)";
    const title = (page.body.match(/<title>([^<]+)/) || [])[1];
    console.log(`  page /business/${first.id} ${page.status} ${page.ms} ms  robots: ${robots}  title: ${title}`);
    const q = encodeURIComponent(first.name || "");
    const s = await get(`/search?q=${q}`);
    console.log(`  search "${first.name}": ${s.status} ${s.ms} ms, found its page: ${s.body.includes(`/business/${first.id}`)}`);
  }
}
const home = await get("/");
console.log(`home ${home.status} ${home.ms} ms  title: ${(home.body.match(/<title>([^<]+)/) || [])[1]}  chip: ${(home.body.match(/state-chip"[^>]*>([^<]+)/) || [])[1]}`);
let total = 0, pagesWithKSAR = 0;
for (let n = 0; n < 30; n++) { const r = await get(`/sitemaps/${n}`); if (r.status !== 200) break; total += (r.body.match(/<loc>/g) || []).length; }
console.log(`sitemap business URLs: ${total}`);
