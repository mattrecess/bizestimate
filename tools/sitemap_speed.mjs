// How long Google waits for our sitemaps (status, time, size).
const SITE = "https://www.seebitda.com";
const t = async (u) => { const s = performance.now(); try { const r = await fetch(u, { signal: AbortSignal.timeout(120000) }); const b = await r.text(); return `${r.status} ${Math.round(performance.now() - s)} ms ${(b.length / 1e6).toFixed(1)} MB ${(b.match(/<loc>/g) || []).length} urls cache=${r.headers.get("x-vercel-cache")}`; } catch (e) { return `FAILED after ${Math.round(performance.now() - s)} ms: ${e.name}`; } };
console.log("index:", await t(`${SITE}/sitemap.xml`));
for (const n of [0, 7, 55, 118]) console.log(`child ${n}:`, await t(`${SITE}/sitemaps/${n}`));
console.log("pages:", await t(`${SITE}/sitemaps/pages`));
