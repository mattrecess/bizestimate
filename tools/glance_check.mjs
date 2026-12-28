// Does the state page show "at a glance"? Section text and link counts only.
const SITE = process.env.SITE || "https://www.seebitda.com";
for (const st of ["ohio", "oklahoma", "california", "wyoming"]) {
  const s = performance.now(); const r = await fetch(`${SITE}/${st}?t=${Date.now()}`); const b = await r.text();
  const g = b.indexOf("at a glance");
  const txt = g > 0 ? b.slice(g, g + 4000).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 330) : "(no glance section)";
  const cityLinks = (b.match(new RegExp(`href="/${st}/[a-z0-9-]+/[a-z0-9-]+"`, "g")) || []).length;
  console.log(`${st}: ${r.status} ${Math.round(performance.now() - s)} ms, industry-in-city links ${cityLinks} | ${txt}`);
}
