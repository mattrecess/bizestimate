// Same-name pages live: titles now differ, duplicates' canonical points at the twin, twins left the sitemaps.
const SITE = "https://www.seebitda.com";
const get = async (id) => { const res = await fetch(`${SITE}/business/${id}`); const h = await res.text();
  if (!/<title/.test(h)) console.log(`  ${id}: status ${res.status}, ${h.length} bytes, no title`);
  return { title: (h.match(/<title>([^<]*)<\/title>/) || [])[1], canon: (h.match(/rel="canonical" href="([^"]+)"/) || [])[1] }; };
for (const id of [12211803, 12334195, 1366640, 1395396]) { const r = await get(id); console.log(`title ${id}: ${(r.title || "").split(":")[0]}`); }
for (const [a, b] of [[19397175, 19363923], [18913739, 19031791], [14958099, 14929998]]) {
  const r = await get(a); console.log(`twin ${a}: canonical -> ${r.canon?.split("/").pop()} (expected ${b}) ${r.canon?.endsWith("/" + b) ? "OK" : "WRONG"}`);
}
const r = await get(19363923); console.log(`keeper 19363923 canonical self: ${r.canon?.endsWith("/19363923") ? "OK" : "WRONG"}`);
