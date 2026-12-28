// Check the Google Ads tag is live on a few pages (IDs only).
const SITE = "https://www.seebitda.com";
for (const p of ["/", "/likely-to-sell", "/value-my-business"]) {
  const b = await (await fetch(`${SITE}${p}?t=${Date.now()}`)).text();
  const js = [...b.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]).filter((s) => s.startsWith("/_next"));
  let inJs = false;
  for (const s of js) { const t = await (await fetch(SITE + s)).text(); if (t.includes("AW-18662890212")) { inJs = true; break; } }
  console.log(`${p}: html has id ${b.includes("AW-18662890212")}, gtag script ${b.includes("googletagmanager.com/gtag/js")}, id in bundle ${inJs}`);
}
const { chromium } = await import("playwright");
const br = await chromium.launch(); const pg = await br.newPage(); const hits = [];
pg.on("request", (r) => { if (/googletagmanager|google\.com\/(pagead|ccm)|googleadservices/.test(r.url())) hits.push(r.url().split("?")[0]); });
await pg.goto(`${SITE}/likely-to-sell`, { waitUntil: "networkidle" });
console.log("browser requests to Google:", [...new Set(hits)].join(" | ") || "none");
console.log("gtag defined:", await pg.evaluate(() => typeof window.gtag));
await br.close();
