// Guides: status, speed, and screenshots of each (top of page and the industry table). Also checks the sitemap lists them.
import { chromium } from "playwright";
const out = process.env.OUT || ".";
const SITE = "https://www.seebitda.com";
const pages = ["/guides", "/guides/industries-likely-to-sell", "/guides/find-off-market-businesses"];
for (const p of pages) { const s = performance.now(); const r = await fetch(SITE + p); const h = await r.text();
  console.log(`${p} ${r.status} ${Math.round(performance.now() - s)} ms; article data ${h.includes('"Article"') ? "yes" : "no"}`); }
const sm = await (await fetch(`${SITE}/sitemaps/pages`)).text();
console.log("pages sitemap lists guides:", pages.every((p) => sm.includes(SITE + p)));
const b = await chromium.launch(); const d = await b.newPage({ viewport: { width: 1280, height: 1000 } });
await d.goto(SITE + pages[1], { waitUntil: "networkidle" }); await d.screenshot({ path: `${out}/g1-top.png` });
await d.locator("table").first().scrollIntoViewIfNeeded(); await d.screenshot({ path: `${out}/g1-table.png` });
await d.goto(SITE + pages[2], { waitUntil: "networkidle" }); await d.screenshot({ path: `${out}/g2-top.png` });
await b.close();
