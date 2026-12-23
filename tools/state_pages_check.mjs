// State landing pages: status, time, title, and whether a state's page shows other states' cities.
const SITE = process.env.SITE || "https://www.seebitda.com";
const pages = ["/texas/plumbing-heating-and-air", "/texas/plumbing-heating-and-air/houston", "/oklahoma/plumbing-heating-and-air",
  "/oklahoma/plumbing-heating-and-air/tulsa", "/missouri/electricians/kansas-city", "/iowa/landscaping-and-lawn-care"];
for (const pass of [1, 2]) {
  for (const p of pages) {
    const t = performance.now();
    const r = await fetch(`${SITE}${p}`, { headers: { "user-agent": "seebitda-state-check" }, redirect: "manual" });
    const body = await r.text();
    const title = (body.match(/<title>([^<]*)/) || [])[1] || "";
    const tx = (body.match(/Houston|Dallas|San Antonio/g) || []).length, ok = (body.match(/Tulsa|Oklahoma City/g) || []).length;
    console.log(`pass${pass} ${p.padEnd(30)} ${r.status} ${String(Math.round(performance.now() - t)).padStart(6)} ms  TXcities=${tx} OKcities=${ok}  ${title.slice(0, 90)}`);
  }
}
// A Texas business page links to its own state's report, not Oklahoma's.
const tx = await (await fetch(`${SITE}/search?q=houston+plumbing`)).text();
const id = (tx.match(/href="\/business\/(\d+)"/) || [])[1];
if (id) { const b = await (await fetch(`${SITE}/business/${id}`)).text();
  console.log(`business ${id} industry links:`, [...new Set([...b.matchAll(/href="(\/(?:texas|oklahoma)\/[^"]+)"/g)].map((m) => m[1]))].join(" ")); }
const sm = await (await fetch(`${SITE}/sitemaps/pages`)).text();
const locs = [...sm.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
const by = {};
for (const l of locs) { const s = new URL(l).pathname.split("/")[1]; by[s] = (by[s] || 0) + 1; }
console.log(`sitemap pages: ${locs.length} urls`, JSON.stringify(by));
const llms = await (await fetch(`${SITE}/llms.txt`)).text();
console.log(llms.split("\n").filter((l) => l.includes("industries](")).join("\n"));
