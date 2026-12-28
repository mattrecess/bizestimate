// Time company pages twice each (first and repeat load), plus their API data. Status and timings only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const ids = (process.env.IDS || "20682873,20657201,19038099,1333593").split(",");
const get = async (u) => { const s = performance.now(); const r = await fetch(SITE + u, { headers: { "user-agent": "seebitda-timing" } }); await r.text(); return `${r.status} ${Math.round(performance.now() - s)}ms`; };
for (const id of ids) {
  const t = Date.now();
  console.log(`${id}: page ${await get(`/business/${id}?t=${t}`)} | again ${await get(`/business/${id}?t=${t + 1}`)} | api ${await get(`/api/businesses/${id}?t=${t}`)}`);
}
