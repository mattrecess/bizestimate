// Load pages in a real browser: time to load, page errors, failed requests, whether the map drew. No personal data.
import { chromium } from "playwright";
const SITE = process.env.SITE || "https://www.seebitda.com";
const browser = await chromium.launch();
for (const u of ["/", "/oklahoma", "/business/1333593", "/texas"]) {
  const page = await browser.newPage();
  const errs = [], bad = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 140)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 140)));
  page.on("response", (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url().replace(SITE, "").slice(0, 80)}`));
  page.on("requestfailed", (r) => bad.push(`failed ${r.url().replace(SITE, "").slice(0, 80)} ${r.failure()?.errorText}`));
  const s = Date.now();
  try { await page.goto(SITE + u, { waitUntil: "load", timeout: 45000 }); } catch (e) { console.log(`${u}: did not load: ${e.message.slice(0, 120)}`); }
  await page.waitForTimeout(4000);
  const map = await page.locator("canvas").count();
  const text = (await page.locator("body").innerText().catch(() => "")).slice(0, 90).replace(/\s+/g, " ");
  console.log(`${u}: ${Date.now() - s} ms, map canvases ${map}, errors ${errs.length}, bad requests ${bad.length} | ${text}`);
  for (const e of [...new Set(errs)].slice(0, 4)) console.log("   error:", e);
  for (const b of [...new Set(bad)].slice(0, 6)) console.log("   request:", b);
  await page.close();
}
await browser.close();
