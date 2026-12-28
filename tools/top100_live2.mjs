// Retry New York's Top 100 with timing; show which Texas rows contain EXXON.
const SITE = process.env.SITE || "https://www.seebitda.com";
for (const st of ["new-york", "new-york", "texas"]) {
  const s = performance.now(); const r = await fetch(`${SITE}/${st}/top-100`); const b = await r.text();
  const ex = (b.replace(/<[^>]+>/g, "\n").split("\n").map((x) => x.trim()).filter((x) => /EXXON/i.test(x)));
  console.log(`${st}: ${r.status} ${Math.round(performance.now() - s)} ms, rows ${(b.match(/<tr/g) || []).length - 1}, exxon cells: ${ex.slice(0, 4).join(" | ") || "none"}`);
}
