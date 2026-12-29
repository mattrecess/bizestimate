// How long Google waits for our sitemaps (status, time, size).
const SITE = "https://www.seebitda.com";
const t = async (u) => { const s = performance.now(); try { const r = await fetch(u, { signal: AbortSignal.timeout(120000) }); const b = await r.text(); return `${r.status} ${Math.round(performance.now() - s)} ms ${(b.length / 1e6).toFixed(1)} MB ${(b.match(/<loc>/g) || []).length} urls cache=${r.headers.get("x-vercel-cache")}`; } catch (e) { return `FAILED after ${Math.round(performance.now() - s)} ms: ${e.name}`; } };
console.log("index:", await t(`${SITE}/sitemap.xml`));
const idx = await (await fetch(`${SITE}/sitemap.xml?t=${Date.now()}`)).text();
const locs = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
console.log(`index lists ${locs.length} sitemaps (${locs.filter((u) => /sitemaps\/\d+$/.test(u)).length} company, ${locs.filter((u) => u.includes("/state/")).length} state)`);
for (const n of [0, 55, 118, 140]) console.log(`child ${n}:`, await t(`${SITE}/sitemaps/${n}`));
for (const st of ["texas", "new-york", "oklahoma"]) console.log(`state ${st}:`, await t(`${SITE}/sitemaps/state/${st}`));
console.log("company again (cached):", await t(`${SITE}/sitemaps/118`));
console.log("pages:", await t(`${SITE}/sitemaps/pages`));
