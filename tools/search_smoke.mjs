// Live search page smoke test: result counts, first result and time for broad, mid and rare queries.
const SITE = process.env.SITE || "https://www.seebitda.com";
for (const q of ["services", "construction", "smith construction", "plumbing tulsa", "minick materials", "jk janitorial", "238220", "zzqxv"]) {
  const t = performance.now();
  const r = await fetch(`${SITE}/search?q=${encodeURIComponent(q)}&t=${Date.now()}`, { headers: { "user-agent": "seebitda-search-smoke" } });
  const body = await r.text();
  const names = [...body.matchAll(/<a href="\/business\/\d+"><b>([^<]+)<\/b>/g)].map((m) => m[1]);
  console.log(`${JSON.stringify(q).padEnd(22)} ${r.status} ${Math.round(performance.now() - t)} ms  ${names.length} results  first: ${names[0] ?? "-"}`);
}
