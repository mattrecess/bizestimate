// Check the plain search page and the IndexNow key file as an AI browser would see them.
const SITE = process.env.SITE || "https://www.seebitda.com";
const ua = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot";
for (const q of ["minick materials", "red dirt septic", "superior building services"]) {
  const r = await fetch(`${SITE}/search?q=${encodeURIComponent(q)}`, { headers: { "User-Agent": ua } });
  const b = await r.text();
  const hits = [...b.matchAll(/href="\/business\/(\d+)"><b>([^<]+)<\/b>/g)].slice(0, 3).map((m) => `${m[2]} (/business/${m[1]})`);
  const owner = b.match(/Owner: ([^·<]+)/)?.[1]?.trim();
  console.log(`search "${q}": HTTP ${r.status}; top: ${hits.join("; ") || "none"}${owner ? `; first owner: ${owner}` : ""}`);
}
const k = await fetch(`${SITE}/indexnow.txt`); console.log("indexnow.txt:", k.status, (await k.text()).length, "chars");
const l = await fetch(`${SITE}/llms.txt`); console.log("llms.txt mentions /search:", (await l.text()).includes("/search?q="));
