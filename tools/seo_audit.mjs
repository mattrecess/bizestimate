// The live Top 100 page: robots meta and the companies as listed.
const SITE = process.env.SITE || "https://www.seebitda.com";
const r = await fetch(SITE + "/oklahoma/top-100"); const b = await r.text();
console.log("HTTP", r.status, "| robots:", b.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? "(none)");
const rows = [...b.matchAll(/<td class="num">(\d+)<\/td><td class="t-name"><a href="\/business\/(\d+)">([^<]+)<\/a><\/td>(?:<td class="hide-md t-muted">([^<]*)<\/td>)?<td class="t-muted">([^<]*)<\/td><td class="num t-strong">([^<]+)<\/td>/g)];
for (const m of rows) console.log(`${m[1].padStart(3)}. ${m[3].replace(/&amp;/g, "&").padEnd(44)} ${m[5].padEnd(16)} ${m[6]}  ${m[4] ?? ""}`);
console.log(rows.length, "rows parsed");
