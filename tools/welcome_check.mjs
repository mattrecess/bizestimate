// The 60-second sign-in invitation: appears after 60 s (across a page change), "Maybe later" hides it, it stays hidden after.
import { chromium } from "playwright";
const out = process.env.OUT || ".";
const SITE = "https://www.seebitda.com";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
await p.goto(`${SITE}/likely-to-sell`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(30_000);
console.log("at 30 s, popup shown:", await p.locator(".signin-dialog").isVisible());
await p.goto(`${SITE}/guides`, { waitUntil: "domcontentloaded" });   // a page change mustn't reset the clock
await p.waitForTimeout(33_000);
const shown = await p.locator(".signin-dialog").isVisible();
console.log("at about 63 s (after a page change), popup shown:", shown, "| title:", shown ? await p.locator("#signin-title").innerText() : "-");
await p.screenshot({ path: `${out}/welcome.png` });
if (shown) await p.locator(".signin-later").click();
console.log("after Maybe later, popup shown:", await p.locator(".signin-dialog").isVisible());
await p.goto(`${SITE}/`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(65_000);
console.log("next 65 s on the map, popup shown again:", await p.locator(".signin-dialog").isVisible());
const m = await b.newPage({ viewport: { width: 390, height: 844 } });
await m.goto(`${SITE}/likely-to-sell`, { waitUntil: "domcontentloaded" });
await m.waitForTimeout(62_000);
await m.screenshot({ path: `${out}/welcome-phone.png` });
console.log("phone popup shown:", await m.locator(".signin-dialog").isVisible());
await b.close();
