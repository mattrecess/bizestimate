// Top 100 pages live: status, indexable, rows, and whether known public names appear. Names only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const bad = /EXXON|PHILLIPS 66|OCCIDENTAL|DEVON ENERGY|EMERSON ELECTRIC|REDDIT|JOHNSON CONTROLS/i;
for (const st of ["texas", "california", "new-york", "florida", "ohio", "wyoming", "alaska", "oklahoma"]) {
  const r = await fetch(`${SITE}/${st}/top-100?t=${Date.now()}`); const b = await r.text();
  const robots = (b.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "indexable";
  const rows = (b.match(/<tr/g) || []).length - 1;
  const hits = [...new Set((b.replace(/<[^>]+>/g, " ").match(bad) || []))];
  const link = (await (await fetch(`${SITE}/${st}?t=${Date.now()}`)).text()).includes(`/${st}/top-100`);
  console.log(`${st}: ${r.status} ${robots}, ${rows} rows, public names: ${hits.join(", ") || "none"}, linked from state page: ${link}`);
}
