// After the thin-page change: robots meta and description on a rich page and on a thin one, and the sitemap size.
const SITE = process.env.SITE || "https://www.seebitda.com";
const pick = (b, re) => (b.match(re)?.[1] ?? "(none)").slice(0, 200);
for (const id of ["1316278", "5316881"]) {
  const b = await (await fetch(`${SITE}/business/${id}`)).text();
  console.log(`/business/${id}: robots=${pick(b, /<meta name="robots" content="([^"]*)"/)} | description=${pick(b, /<meta name="description" content="([^"]*)"/)}`);
  console.log(`   "What they do" before the value box: ${b.indexOf("What they do") > -1 && b.indexOf("What they do") < b.indexOf("bp-hero")}`);
}
const idx = await (await fetch(SITE + "/sitemap.xml")).text();
const kids = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
let total = 0;
for (const u of kids) total += [...(await (await fetch(u)).text()).matchAll(/<loc>/g)].length;
console.log(`sitemap: ${kids.length} files, ${total.toLocaleString()} URLs`);
