// After a state launch: are the launched states' businesses on the map, in search and the sitemap, and their pages
// indexable? Plus response times. Public URLs only; prints counts, names and timings.
const SITE = process.env.SITE || "https://www.seebitda.com";
const get = async (u) => { const s = performance.now(); const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-launch-check" } }); const b = await r.text(); return { status: r.status, body: b, ms: Math.round(performance.now() - s) }; };
// Wave 4 (Dec 25): one city per launched state.
const cities = { AZ: ["Phoenix", "-112.12,33.42,-112.0,33.5"], TN: ["Nashville", "-86.82,36.13,-86.74,36.19"],
  AL: ["Birmingham", "-86.85,33.49,-86.77,33.54"], UT: ["Salt Lake City", "-111.93,40.73,-111.85,40.78"],
  KY: ["Louisville", "-85.79,38.22,-85.72,38.27"], MS: ["Jackson", "-90.22,32.28,-90.16,32.33"],
  MT: ["Billings", "-108.56,45.76,-108.48,45.8"], SD: ["Sioux Falls", "-96.76,43.52,-96.7,43.57"],
  ND: ["Fargo", "-96.83,46.85,-96.77,46.9"], WY: ["Cheyenne", "-104.84,41.12,-104.78,41.16"] };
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
for (const st of ["arizona", "tennessee", "wyoming"]) { const r = await get(`/${st}`); console.log(`state page /${st}: ${r.status} ${r.ms} ms  robots: ${(r.body.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "(indexable)"}`); }
for (const st of ["AZ", "TN"]) { const r = await get(`/api/places?state=${st}`); console.log(`places ${st}: ${r.status} ${r.ms} ms ${r.body.length} bytes`); }
