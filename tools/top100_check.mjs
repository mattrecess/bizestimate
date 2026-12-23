// Each launched state's Top 100: status, time, robots (noindex until published), rows and the first few names.
const SITE = process.env.SITE || "https://www.seebitda.com";
for (const st of ["oklahoma", "texas", "colorado", "missouri", "louisiana", "iowa", "kansas", "nebraska", "arkansas", "new-mexico", "florida"]) {
  const t = performance.now();
  const r = await fetch(`${SITE}/${st}/top-100`, { headers: { "user-agent": "seebitda-top100-check" } });
  const b = await r.text();
  const robots = (b.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || "index";
  const names = [...b.matchAll(/href="\/business\/\d+"[^>]*>([^<]+)</g)].map((m) => m[1]);
  console.log(`${st.padEnd(11)} ${r.status} ${String(Math.round(performance.now() - t)).padStart(6)} ms robots=${robots} rows=${names.length}  ${names.slice(0, 5).join(" | ")}`);
}
