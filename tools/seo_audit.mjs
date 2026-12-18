// What Google sees: robots.txt, the sitemap (how many URLs, which kinds), and the title, description,
// canonical, headings, structured data and size of a few key pages. Prints facts only.
import fs from "node:fs";
const SITE = process.env.SITE || "https://www.seebitda.com";
const OUT = process.env.OUT || "shots";
fs.mkdirSync(OUT, { recursive: true });
const get = async (p) => { const t0 = Date.now(); const r = await fetch(SITE + p, { redirect: "follow" }); const body = await r.text(); return { status: r.status, ms: Date.now() - t0, body, url: r.url }; };
const robots = await get("/robots.txt");
console.log("robots.txt", robots.status, "|", robots.body.replace(/\n/g, " | ").slice(0, 300));
const sm = await get("/sitemap.xml");
const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
console.log("sitemap.xml", sm.status, `${locs.length} entries`, sm.body.includes("<sitemapindex") ? "(index of sitemaps)" : "");
const kinds = {};
for (const u of locs) { const k = u.replace(SITE, "").split("/")[1] || "(home)"; kinds[k] = (kinds[k] || 0) + 1; }
console.log("sitemap by section:", JSON.stringify(kinds));
if (sm.body.includes("<sitemapindex")) {
  for (const u of locs.slice(0, 3)) { const r = await fetch(u); const b = await r.text(); console.log("  child", u, r.status, [...b.matchAll(/<loc>/g)].length, "urls"); }
}
const pick = (b, re) => (b.match(re)?.[1] ?? "(none)").replace(/\s+/g, " ").slice(0, 160);
for (const p of ["/", "/business/1316278", "/oklahoma", "/oklahoma/plumbing-heating-air/tulsa", "/value-my-business", "/methodology"]) {
  try {
    const r = await get(p);
    const b = r.body;
    console.log(`\n${p} -> ${r.status} in ${r.ms}ms, ${Math.round(b.length / 1024)}KB${r.url !== SITE + p ? ` (redirected to ${r.url})` : ""}`);
    console.log("  title:", pick(b, /<title>([^<]*)<\/title>/i));
    console.log("  description:", pick(b, /<meta name="description" content="([^"]*)"/i));
    console.log("  canonical:", pick(b, /<link rel="canonical" href="([^"]*)"/i));
    console.log("  robots meta:", pick(b, /<meta name="robots" content="([^"]*)"/i));
    console.log("  h1:", pick(b, /<h1[^>]*>([\s\S]*?)<\/h1>/i).replace(/<[^>]+>/g, ""));
    console.log("  json-ld types:", [...b.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]).slice(0, 8).join(", ") || "(none)");
    console.log("  visible words:", b.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length);
  } catch (e) { console.log(p, "ERROR", String(e)); }
}
