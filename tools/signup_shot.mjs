// Screenshots of the ad landing list as a signed-out visitor: desktop top, desktop at row 25, phone top.
import { chromium } from "playwright";
const out = process.env.OUT || ".";
const b = await chromium.launch();
const d = await b.newPage({ viewport: { width: 1280, height: 900 } });
await d.goto("https://www.seebitda.com/likely-to-sell", { waitUntil: "networkidle" });
await d.screenshot({ path: `${out}/desk-top.png` });
await d.locator(".signup-more").scrollIntoViewIfNeeded();
await d.screenshot({ path: `${out}/desk-more.png` });
const m = await b.newPage({ viewport: { width: 390, height: 844 } });
await m.goto("https://www.seebitda.com/likely-to-sell", { waitUntil: "networkidle" });
await m.screenshot({ path: `${out}/phone-top.png` });
await b.close();
console.log("shots done");
