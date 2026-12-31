// Loads random company pages from our sitemaps the way a crawler would: status, time, noindex (should be none, since
// sitemaps list only pages meant for search), title uniqueness, visible words, and how many fields show a dash.
const SITE = "https://www.seebitda.com";
const idx = await (await fetch(`${SITE}/sitemap.xml`)).text();
const maps = [...idx.matchAll(/<loc>([^<]+\/sitemaps\/\d+)<\/loc>/g)].map((m) => m[1]);
const pick = (a, n) => [...a].sort(() => Math.random() - 0.5).slice(0, n);
const urls = [];
for (const m of pick(maps, 12)) {
  const x = await (await fetch(m)).text();
  urls.push(...pick([...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((r) => r[1]), 15));
}
const titles = new Map(); let noindex = 0, bad = 0, slow = 0; const words = [], dashes = [], thin = [];
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<footer[\s\S]*?<\/footer>/g, " ")
  .replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();
for (const u of urls) {
  const t = Date.now(); const r = await fetch(u); const h = await r.text(); const ms = Date.now() - t;
  if (r.status !== 200) { bad++; continue; }
  if (ms > 3000) slow++;
  if (/<meta name="robots" content="[^"]*noindex/.test(h)) noindex++;
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  titles.set(title, (titles.get(title) || 0) + 1);
  const main = (h.match(/<main[\s\S]*<\/main>/) || [h])[0];
  const w = strip(main).split(" ").length; words.push(w);
  const d = (strip(main).match(/ — /g) || []).length; dashes.push(d);
  if (w < 250) thin.push(u.split("/").pop());
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
console.log(`pages loaded: ${urls.length}; errors ${bad}; over 3 s ${slow}`);
console.log(`listed in sitemap but marked noindex: ${noindex}`);
console.log(`duplicate titles in sample: ${[...titles.values()].filter((v) => v > 1).length}`);
console.log(`visible words in main content: median ${med(words)}, 10th pct ${pct(words, 0.1)}, 90th pct ${pct(words, 0.9)}`);
console.log(`pages under 250 words: ${thin.length} (ids ${thin.slice(0, 10).join(", ")})`);
console.log(`empty fields shown as a dash: median ${med(dashes)}, 90th pct ${pct(dashes, 0.9)}`);
