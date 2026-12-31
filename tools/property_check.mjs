// "The building" on live Florida company pages: shown, wording, and no person's name. Takes ids from IDS env.
import { chromium } from "playwright";
const out = process.env.OUT || ".";
const ids = (process.env.IDS || "20226809,21108926,21106543,20396947").split(",").filter(Boolean);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1000 } });
p.setDefaultTimeout(90_000);
for (const id of ids) { const t = Date.now(); const r = await fetch(`https://www.seebitda.com/business/${id}`); await r.text(); console.log(`fetch ${id}: ${r.status} ${Date.now() - t} ms`); }
for (const id of ids) {
  await p.goto(`https://www.seebitda.com/business/${id}`, { waitUntil: "domcontentloaded" });
  const box = p.locator(".bp-owner", { hasText: "The building" });
  const shown = await box.count();
  const txt = shown ? (await box.first().innerText()).replace(/\n/g, " | ").replace(/\$[\d.,]+[KMB]?/g, "$…") : "";
  console.log(`${id}: shown ${shown > 0} | ${txt.slice(0, 260)}`);
  if (shown && id === ids[0]) { await box.first().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/building.png` }); }
}
await b.close();
