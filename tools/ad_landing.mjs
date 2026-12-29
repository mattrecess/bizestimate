// Ad landing pages as an ad visitor sees them (status, load time, what's above the fold, Vercel analytics script). No names.
const { chromium } = await import("playwright");
const br = await chromium.launch();
for (const [dev, vp] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1366, height: 800 }]]) {
  for (const p of ["/likely-to-sell?utm_source=google&utm_medium=cpc&utm_campaign=search-us&gclid=test123", "/value-my-business?utm_source=google&utm_medium=cpc"]) {
    const pg = await br.newPage({ viewport: vp, userAgent: dev === "mobile" ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" : undefined });
    const req = []; pg.on("request", (r) => { if (/_vercel\/insights|va\.vercel-scripts|vitals/.test(r.url())) req.push(r.url().split("?")[0].replace("https://www.seebitda.com", "")); });
    const s = Date.now(); const r = await pg.goto(`https://www.seebitda.com${p}`, { waitUntil: "load" }); const ms = Date.now() - s;
    await pg.waitForTimeout(3000);
    const fold = await pg.evaluate(() => { const out = []; for (const el of document.querySelectorAll("h1,h2,p,a.btn,button")) { const b = el.getBoundingClientRect(); if (b.top < innerHeight && b.bottom > 0 && el.innerText.trim()) out.push(`${el.tagName}: ${el.innerText.trim().slice(0, 80)}`); } return out.slice(0, 8); });
    const rows = await pg.evaluate(() => document.querySelectorAll("table tbody tr").length);
    console.log(`\n[${dev}] ${p.split("?")[0]} ${r.status()} load ${ms} ms, table rows ${rows}, analytics requests: ${[...new Set(req)].join(", ") || "NONE"}`);
    fold.forEach((f) => console.log("   " + f));
    await pg.close();
  }
}
await br.close();
