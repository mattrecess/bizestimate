// Every state's Top 100 list as "rank | id | name | city | value" for review (public estimates only).
const SITE = process.env.SITE || "https://www.seebitda.com";
const states = ["oklahoma", "texas", "kansas", "arkansas", "missouri", "iowa", "nebraska", "colorado", "louisiana", "new-mexico"];
for (const s of states) {
  const html = await (await fetch(`${SITE}/${s}/top-100`)).text();
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
  console.log(`== ${s}`);
  for (const row of body.split("</tr>")) {
    const id = row.match(/\/business\/(\d+)/)?.[1];
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").trim());
    if (cells.length) console.log([cells[0], id, ...cells.slice(1, 4)].join(" | "));
  }
}
