// After a state launch: are the launched states' businesses on the map, in search and the sitemap, and their pages
// indexable? Plus response times. Public URLs only; prints counts, names and timings.
const SITE = process.env.SITE || "https://www.seebitda.com";
const get = async (u) => { const s = performance.now(); const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-launch-check" } }); const b = await r.text(); return { status: r.status, body: b, ms: Math.round(performance.now() - s) }; };
// Wave 5 (Dec 26): one city per launched state.
const cities = { GA: ["Atlanta", "-84.42,33.73,-84.35,33.79"], NC: ["Charlotte", "-80.87,35.2,-80.81,35.25"],
  VA: ["Richmond", "-77.47,37.52,-77.41,37.57"], IN: ["Indianapolis", "-86.18,39.75,-86.13,39.8"],
  WI: ["Milwaukee", "-87.94,43.02,-87.89,43.06"], MN: ["Minneapolis", "-93.29,44.96,-93.24,45.0"],
  ID: ["Boise", "-116.23,43.6,-116.18,43.63"], WV: ["Charleston", "-81.66,38.33,-81.61,38.37"] };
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
for (const st of ["georgia", "north-carolina", "west-virginia"]) { const r = await get(`/${st}`); console.log(`state page /${st}: ${r.status} ${r.ms} ms  robots: ${(r.body.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "(indexable)"}`); }
for (const st of ["GA", "MN"]) { const r = await get(`/api/places?state=${st}`); console.log(`places ${st}: ${r.status} ${r.ms} ms ${r.body.length} bytes`); }
