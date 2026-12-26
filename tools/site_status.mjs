// Is the site up? Status, time and a short error snippet per URL. Public URLs only.
const SITE = process.env.SITE || "https://www.seebitda.com";
for (const u of ["/", "/api/points?bbox=-97.7,35.3,-97.3,35.6", "/business/1333593", "/oklahoma", "/search?q=plumbing", "/api/places?state=OK", "/robots.txt"]) {
  const s = performance.now();
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 30000);
    const r = await fetch(SITE + u, { signal: ctl.signal, headers: { "user-agent": "seebitda-status-check" } });
    const b = await r.text(); clearTimeout(t);
    const err = r.status >= 400 ? b.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 160) : "";
    console.log(`${u.padEnd(45)} ${r.status} ${Math.round(performance.now() - s)} ms ${b.length} bytes ${err}`);
  } catch (e) { console.log(`${u.padEnd(45)} FAILED after ${Math.round(performance.now() - s)} ms: ${e.name} ${e.message}`); }
}
