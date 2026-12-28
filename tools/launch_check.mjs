// After a state launch: are the launched states' businesses on the map, in search and the sitemap, and their pages
// indexable? Plus response times. Public URLs only; prints counts, names and timings.
const SITE = process.env.SITE || "https://www.seebitda.com";
const get = async (u) => { const s = performance.now(); const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-launch-check" } }); const b = await r.text(); return { status: r.status, body: b, ms: Math.round(performance.now() - s) }; };
// Latest launch: one city per state.
const cities = { NY: ["New York", "-74.01,40.7,-73.97,40.73"], NYB: ["Buffalo", "-78.89,42.87,-78.85,42.9"],
  IL: ["Chicago", "-87.65,41.87,-87.61,41.9"], MA: ["Boston", "-71.07,42.34,-71.04,42.37"], NH: ["Manchester", "-71.48,42.98,-71.44,43.0"],
  ME: ["Portland", "-70.28,43.65,-70.24,43.67"], HI: ["Honolulu", "-157.87,21.29,-157.83,21.32"], RI: ["Providence", "-71.43,41.81,-71.39,41.84"],
  DE: ["Wilmington", "-75.57,39.73,-75.53,39.76"], AK: ["Anchorage", "-149.92,61.2,-149.86,61.23"] };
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
for (const st of ["new-york", "illinois", "alaska"]) { const r = await get(`/${st}`); console.log(`state page /${st}: ${r.status} ${r.ms} ms  robots: ${(r.body.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "(indexable)"}`); }
for (const st of ["NY", "IL"]) { const r = await get(`/api/places?state=${st}`); console.log(`places ${st}: ${r.status} ${r.ms} ms ${r.body.length} bytes`); }
