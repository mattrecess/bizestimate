// Speed and results of the map's filters: likely to sell (was slow), and the new location filter (state, county,
// city). Counts and timings only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const OKBOX = "-98.2,35.2,-96.8,36.4";   // a map view around Oklahoma City
const get = async (label, path) => {
  const t = performance.now();
  const r = await fetch(`${SITE}${path}`, { headers: { "user-agent": "seebitda-filters-check" } });
  const body = await r.text();
  let n = "";
  try { const j = JSON.parse(body); n = j.features ? `${j.features.length} pins` : j.total !== undefined ? `total ${j.total}`
    : j.counties ? `${j.counties.length} counties, ${j.cities.length} cities` : Array.isArray(j.rows) ? `${j.rows.length} rows` : ""; } catch { n = body.slice(0, 80); }
  console.log(`${label.padEnd(40)} ${r.status} ${String(Math.round(performance.now() - t)).padStart(6)} ms  ${n}`);
};
for (const pass of [1, 2]) {
  console.log(`-- pass ${pass}`);
  await get("map plain (OKC view)", `/api/points?bbox=${OKBOX}`);
  await get("map likely to sell (OKC view)", `/api/points?bbox=${OKBOX}&sell=40`);
  await get("map likely to sell, high (OKC view)", `/api/points?bbox=${OKBOX}&sell=60`);
  await get("count likely to sell", `/api/businesses/count?sell=40`);
  await get("places TX", `/api/places?state=TX`);
  await get("map state=TX", `/api/points?st=TX`);
  await get("map county=Harris TX", `/api/points?st=TX&county=Harris`);
  await get("map city=Wichita KS", `/api/points?st=KS&city=Wichita`);
  await get("list county=Tulsa OK", `/api/businesses?st=OK&county=Tulsa`);
  await get("count county=Tulsa OK", `/api/businesses/count?st=OK&county=Tulsa`);
  await get("map OK public included", `/api/points?bbox=${OKBOX}&public=1`);
}
