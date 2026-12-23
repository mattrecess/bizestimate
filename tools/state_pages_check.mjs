// State landing pages: status, time, title, and whether a state's page shows other states' cities.
const SITE = process.env.SITE || "https://www.seebitda.com";
const pages = ["/texas", "/texas/construction", "/texas/construction/houston", "/new-mexico", "/colorado/restaurants",
  "/oklahoma", "/oklahoma/construction", "/oklahoma/construction/tulsa", "/kansas", "/nebraska", "/louisiana",
  "/florida", "/notastate", "/oklahoma/top-100", "/llms.txt"];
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
const sm = await (await fetch(`${SITE}/sitemaps/pages`)).text();
const locs = [...sm.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
const by = {};
for (const l of locs) { const s = new URL(l).pathname.split("/")[1]; by[s] = (by[s] || 0) + 1; }
console.log(`sitemap pages: ${locs.length} urls`, JSON.stringify(by));
const llms = await (await fetch(`${SITE}/llms.txt`)).text();
console.log(llms.split("\n").filter((l) => l.includes("industries](")).join("\n"));
