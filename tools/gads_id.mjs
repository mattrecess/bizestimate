// Google Ads tag: live ID and whether each conversion label is set (lengths only).
const SITE = "https://www.seebitda.com";
const b = await (await fetch(`${SITE}/?t=${Date.now()}`)).text();
console.log("gtag ids in html:", [...new Set([...b.matchAll(/gtag\/js\?id=([A-Za-z0-9-]+)/g)].map((m) => m[1]))].join(", "));
const js = [...new Set([...b.matchAll(/(\/_next\/static\/[^"'\s]+?\.js)/g)].map((m) => m[1]))];
let found = false;
for (const s of js) {
  const t = await (await fetch(SITE + s)).text();
  const m = t.match(/signup:("[^"]*"|void 0|undefined)\s*,\s*pro:("[^"]*"|void 0|undefined)\s*,\s*claim:("[^"]*"|void 0|undefined)/);
  if (m) { found = true; console.log("labels (signup | pro | claim):", m.slice(1).map((x) => x.startsWith('"') ? (x.length > 2 ? `set, ${x.length - 2} chars` : "EMPTY") : "MISSING").join(" | ")); break; }
}
if (!found) console.log(`labels: pattern not found in ${js.length} chunks`);
