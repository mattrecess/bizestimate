// Industry value pages: status, time, key figures shown, FAQ markup, sitemap and index links. Public figures only.
import { chromium } from "playwright";
const out = process.env.OUT || ".";
const SITE = "https://www.seebitda.com";
const sm = await (await fetch(`${SITE}/sitemaps/pages`)).text();
const urls = [...sm.matchAll(/value-my-business\/([a-z0-9-]+)</g)].map((m) => m[1]);
console.log(`sitemap: ${urls.length} industry value pages`);
const idx = await (await fetch(`${SITE}/value-my-business`)).text();
console.log(`calculator page links: ${(idx.match(/href="\/value-my-business\/[a-z0-9-]+"/g) || []).length}`);
let bad = 0, slow = [];
for (const s of urls) {
  const t = Date.now(); const r = await fetch(`${SITE}/value-my-business/${s}`); const h = await r.text(); const ms = Date.now() - t;
  const ok = r.status === 200 && h.includes("Typical value by size") && h.includes("FAQPage");
  if (!ok) { bad++; console.log(`  PROBLEM ${s} ${r.status}`); }
  if (ms > 5000) slow.push(`${s} ${ms}ms`);
}
console.log(`all pages: ${urls.length - bad} ok, ${bad} problems; over 5 s cold: ${slow.length ? slow.join(", ") : "none"}`);
const t = Date.now(); await fetch(`${SITE}/value-my-business/${urls[0]}`); console.log(`warm repeat: ${Date.now() - t} ms`);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
for (const s of ["funeral-homes", "restaurants"].filter((x) => urls.includes(x)).concat(urls.slice(0, 1))) {
  await p.goto(`${SITE}/value-my-business/${s}`, { waitUntil: "domcontentloaded" });
  const h1 = await p.locator("h1").innerText();
  const lede = (await p.locator(".lede").innerText()).slice(0, 160);
  console.log(`${s}: "${h1}" | ${lede}`);
}
await p.goto(`${SITE}/value-my-business/funeral-homes`, { waitUntil: "domcontentloaded" });
await p.screenshot({ path: `${out}/iv-full.png`, fullPage: true });
const m = await b.newPage({ viewport: { width: 390, height: 844 } });
await m.goto(`${SITE}/value-my-business/funeral-homes`, { waitUntil: "domcontentloaded" });
await m.screenshot({ path: `${out}/iv-phone.png` });
await b.close();
