// First builds of pages nobody has opened yet (no page cache), then the same again, to see how fast the
// database answers cold. Pages are picked from industries/cities the earlier checks never opened.
const SITE = process.env.SITE || "https://www.seebitda.com";
const pages = ["/texas/electricians", "/texas/restaurants/dallas", "/texas/landscaping-and-lawn-care/austin",
  "/colorado/electricians", "/louisiana/pest-control", "/missouri/plumbing-heating-and-air/st-louis",
  "/arkansas/electricians", "/kansas/landscaping-and-lawn-care/wichita", "/oklahoma/electricians/oklahoma-city",
  "/new-mexico/restaurants/albuquerque", "/iowa/electricians/des-moines", "/nebraska/pest-control"];
const stamp = Date.now();
for (const pass of [1, 2]) {
  for (const p of pages) {
    const t = performance.now();
    const r = await fetch(`${SITE}${p}`, { headers: { "user-agent": "seebitda-cold-check" } });
    await r.text();
    console.log(`pass${pass} ${p.padEnd(44)} ${r.status} ${String(Math.round(performance.now() - t)).padStart(6)} ms`);
  }
}
for (const q of ["acme roofing", "hill country plumbing", "rocky mountain electric", "bayou pest", `smith ${stamp % 97} construction`]) {
  const t = performance.now();
  const r = await fetch(`${SITE}/search?q=${encodeURIComponent(q)}`, { headers: { "user-agent": "seebitda-cold-check" } });
  await r.text();
  console.log(`search ${JSON.stringify(q).padEnd(30)} ${r.status} ${Math.round(performance.now() - t)} ms`);
}
