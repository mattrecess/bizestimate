// Company pages as Googlebot meets them: first (uncached) load, then cached. Ids from the live sitemap. Timings only.
const SITE = "https://www.seebitda.com";
const idx = await (await fetch(`${SITE}/sitemap.xml`)).text();
const kids = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => /sitemaps\/\d+/.test(u));
const pick = [kids[3], kids[40], kids[90], kids[115]].filter(Boolean);
const times = []; const hits = []; const ttfb = [];
for (const k of pick) {
  const x = await (await fetch(k)).text();
  const urls = [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  for (const u of urls.sort(() => Math.random() - 0.5).slice(0, 6)) {
    const s = performance.now(); const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; seebitda-check)" } }); await r.text();
    const ms = Math.round(performance.now() - s); times.push(ms); hits.push(r.headers.get("x-vercel-cache"));
    const s2 = performance.now(); await (await fetch(u)).text(); ttfb.push(Math.round(performance.now() - s2));
  }
}
times.sort((a, b) => a - b); ttfb.sort((a, b) => a - b);
const q = (a, p) => a[Math.floor(a.length * p)];
console.log(`first load (n=${times.length}): median ${q(times, .5)} ms, p90 ${q(times, .9)} ms, max ${times.at(-1)} ms; cache ${JSON.stringify(hits.reduce((m, h) => (m[h] = (m[h] || 0) + 1, m), {}))}`);
console.log(`second load: median ${q(ttfb, .5)} ms, p90 ${q(ttfb, .9)} ms`);
