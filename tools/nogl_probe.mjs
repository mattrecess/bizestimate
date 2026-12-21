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
console.log("map note:", await p.getByText("can’t be shown in this browser").count(), "| business cards:", await p.locator(".biz-card, .card, article").count());
await b.close();
