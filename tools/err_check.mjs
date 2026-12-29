// Error bodies from failing endpoints (status, time, first 300 chars).
const SITE = "https://www.seebitda.com";
for (const p of ["/api/points?bbox=-97.7,35.3,-97.3,35.6", "/api/points?bbox=-97.6,35.4,-97.5,35.5", "/api/businesses?limit=1", "/business/1333593", "/business/1289747", "/api/businesses/1289747"]) {
  const s = Date.now();
  try { const r = await fetch(SITE + p, { signal: AbortSignal.timeout(40000) }); const b = await r.text();
    console.log(`${p} ${r.status} ${Date.now() - s} ms ${r.status >= 400 ? b.replace(/\s+/g, " ").slice(0, 300) : ""}`);
  } catch (e) { console.log(`${p} FAILED ${Date.now() - s} ms ${e.name}`); }
}
