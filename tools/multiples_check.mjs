// The EBITDA multiples page's table, as text (public estimates only).
const SITE = process.env.SITE || "https://www.seebitda.com";
const t = performance.now();
const html = await (await fetch(`${SITE}/ebitda-multiples`)).text();
console.log(`fetched in ${Math.round(performance.now() - t)} ms, ${html.length} bytes`);
const lede = html.match(/<p class="lede">([\s\S]*?)<\/p>/);
console.log("lede:", lede?.[1].replace(/<[^>]+>/g, ""));
const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
for (const row of body.split("</tr>").slice(0, 80)) {
  const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
  if (cells.length) console.log(cells.join(" | "));
}
