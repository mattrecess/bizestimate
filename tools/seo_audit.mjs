// Count the business pages across every child sitemap (and how many children are empty).
const SITE = process.env.SITE || "https://www.seebitda.com";
const idx = await (await fetch(SITE + "/sitemap.xml")).text();
const kids = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
let total = 0, empty = 0, failed = 0; const sizes = [];
for (let i = 0; i < kids.length; i += 8) {
  await Promise.all(kids.slice(i, i + 8).map(async (u) => {
    try { const r = await fetch(u); const b = await r.text(); if (!r.ok) { failed++; return; }
      const n = [...b.matchAll(/<loc>/g)].length; total += n; if (!n) empty++; sizes.push([u.split("/").pop(), n]); }
    catch { failed++; }
  }));
}
sizes.sort((a, b) => b[1] - a[1]);
console.log(`children: ${kids.length}, empty: ${empty}, failed: ${failed}, total URLs: ${total}`);
console.log("largest:", sizes.slice(0, 8).map(([k, n]) => `${k}=${n}`).join(" "));
