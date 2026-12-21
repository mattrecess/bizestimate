// The home page in a browser with WebGL turned off (like a visitor with graphics acceleration disabled):
// the page should show the list and a note in place of the map, not an error screen.
import { chromium } from "playwright";
const SITE = process.env.SITE || "https://www.seebitda.com";
const b = await chromium.launch({ args: ["--disable-3d-apis", "--disable-webgl", "--disable-gpu"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message.slice(0, 200)));
await p.goto(SITE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
await p.waitForTimeout(8000);
console.log("error screen:", await p.getByText("Something went wrong").count(), "| app error:", await p.getByText("Application error").count());
console.log("fallback map:", await p.locator(".leaflet-container").count(), "| map image tiles:", await p.locator(".leaflet-tile-loaded").count(), "| price tags:", await p.locator(".fm-tag").count(), "| business cards:", await p.locator(".biz-card, .card, article").count());
await p.screenshot({ path: `${process.env.OUT || "."}/nogl_home.png` });
const tag = p.locator(".fm-tag").first();
if (await tag.count()) { await tag.click(); await p.waitForTimeout(3000); console.log("after clicking a tag, profile open:", await p.locator(".profile").count()); }
await b.close();
