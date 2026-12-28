// Google Ads tag: which ID the live site loads, and whether the conversion labels are in the bundle (shape only).
const SITE = "https://www.seebitda.com";
const b = await (await fetch(`${SITE}/?t=${Date.now()}`)).text();
console.log("gtag ids in html:", [...new Set([...b.matchAll(/gtag\/js\?id=([A-Za-z0-9-]+)/g)].map((m) => m[1]))].join(", "));
const js = [...b.matchAll(/src="(\/_next[^"]+\.js)"/g)].map((m) => m[1]);
for (const s of js) {
  const t = await (await fetch(SITE + s)).text();
  const i = t.indexOf("send_to");
  if (i >= 0 && t.includes("signup")) {
    const m = t.match(/signup:"([^"]*)",pro:"([^"]*)",claim:"([^"]*)"/);
    console.log("labels:", m ? m.slice(1).map((x) => (x ? `${x.length} chars${/^\d+$/.test(x) ? " (digits only: wrong?)" : ""}` : "MISSING")).join(" | ") : "pattern not found");
    break;
  }
}
const { chromium } = await import("playwright");
const br = await chromium.launch(); const pg = await br.newPage(); const hits = new Set();
pg.on("request", (r) => { const m = r.url().match(/(?:viewthroughconversion|rmkt\/collect)\/(\d+)/); if (m) hits.add(m[1]); });
await pg.goto(`${SITE}/likely-to-sell`, { waitUntil: "networkidle" });
console.log("browser reports to account:", [...hits].join(", ") || "none");
await br.close();
