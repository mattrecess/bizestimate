// Benefits & insurance on a live business page, and the Pro route locked when signed out. Booleans and codes only.
import { chromium } from "playwright";
const SITE = process.env.SITE || "https://www.seebitda.com";
const ID = process.env.CHECK_ID || "1333593";
const api = await fetch(`${SITE}/api/benefits/${ID}`);
console.log("signed-out /api/benefits:", api.status);
const html = await (await fetch(`${SITE}/business/${ID}`)).text();
console.log("page HTML has broker or premium fields:", /broker_commissions|"premium"/.test(html));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${SITE}/business/${ID}`, { waitUntil: "networkidle" });
const sec = page.locator("h2", { hasText: "Benefits & insurance" });
console.log("section shown:", await sec.count() > 0);
if (await sec.count()) {
  const box = sec.locator("xpath=..");
  console.log("insurer rows:", await box.locator("tbody tr").count());
  const btn = box.getByRole("button", { name: /premiums and brokers/i });
  console.log("Pro button shown:", await btn.count() > 0);
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(1500); console.log("after click:", (await box.locator("p.muted").last().innerText()).slice(0, 80)); }
}
await browser.close();
