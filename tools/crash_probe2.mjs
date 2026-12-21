// Signed-in-style session (account in localStorage; the server still treats it as signed out) through the
// views that touch the new states: table layout, filters, typing a Kansas city, a zoomed-out map. Prints errors.
import { chromium } from "playwright";
const SITE = process.env.SITE || "https://www.seebitda.com";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("bizestimate:account", JSON.stringify({ email: "probe@example.com", name: "Probe", picture: null })); } catch {} });
const p = await ctx.newPage();
let step = "start";
p.on("pageerror", (e) => console.log(`[${step}] PAGE ERROR ${e.message}\n${(e.stack || "").split("\n").slice(0, 8).join("\n")}`));
p.on("console", (m) => m.type() === "error" && !/tile|Failed to load resource/.test(m.text()) && console.log(`[${step}] console ${m.text().slice(0, 600)}`));
const check = async (s) => { await p.waitForTimeout(3500); console.log(`${s}: app error ${await p.getByText("Application error").count()}`); };
const go = async (s, u) => { step = s; await p.goto(SITE + u, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log(s, "goto", e.message)); await check(s); };
await go("home signed-in", "/");
await go("table", "/?layout=table");
step = "table sort"; for (const h of await p.locator("th button, th").all()) { await h.click({ timeout: 2000 }).catch(() => {}); } await check(step);
await go("table KS row", "/?layout=table&id=10696844");
await go("home again", "/");
step = "type wichita"; const box = p.locator('input[type="search"], input[placeholder*="earch"]').first();
await box.fill("wichita").catch((e) => console.log("fill", e.message)); await check(step);
await box.press("Enter").catch(() => {}); await check("enter wichita");
step = "pills"; for (const pill of await p.locator("button.pill").all()) { await pill.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(800); } await check(step);
step = "zoom out"; await go("home3", "/"); const map = p.locator("canvas").first(); const bb = await map.boundingBox().catch(() => null);
if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(500); } await check("zoomed out");
  await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2 + 100, bb.y + bb.height / 2 + 300, { steps: 10 }); await p.mouse.up(); await check("panned north"); }
for (const id of ["10794424", "10696844"]) await go(`biz ${id} panel`, `/?id=${id}`);
await b.close();
