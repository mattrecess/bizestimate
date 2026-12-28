// After a state launch: are the launched states' businesses on the map, in search and the sitemap, and their pages
// indexable? Plus response times. Public URLs only; prints counts, names and timings.
const SITE = process.env.SITE || "https://www.seebitda.com";
const get = async (u) => { const s = performance.now(); const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-launch-check" } }); const b = await r.text(); return { status: r.status, body: b, ms: Math.round(performance.now() - s) }; };
// Latest launch: one city per state.
const cities = { CA: ["Los Angeles", "-118.27,34.03,-118.22,34.07"], CAS: ["San Jose", "-121.91,37.32,-121.86,37.35"],
  FL: ["Miami", "-80.21,25.76,-80.18,25.79"], PA: ["Philadelphia", "-75.18,39.94,-75.14,39.97"], NJ: ["Newark", "-74.19,40.72,-74.15,40.75"],
  WA: ["Seattle", "-122.35,47.6,-122.32,47.62"], MD: ["Baltimore", "-76.63,39.28,-76.6,39.3"], OR: ["Portland", "-122.69,45.51,-122.66,45.53"],
  CT: ["Hartford", "-72.7,41.75,-72.66,41.78"], VT: ["Burlington", "-73.23,44.46,-73.19,44.49"] };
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
for (const st of ["california", "florida", "vermont"]) { const r = await get(`/${st}`); console.log(`state page /${st}: ${r.status} ${r.ms} ms  robots: ${(r.body.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "(indexable)"}`); }
for (const st of ["CA", "FL"]) { const r = await get(`/api/places?state=${st}`); console.log(`places ${st}: ${r.status} ${r.ms} ms ${r.body.length} bytes`); }
