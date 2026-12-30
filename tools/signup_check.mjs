// The ad landing list as a signed-out visitor sees it: rows shown, sign-up prompts, radar buttons, speed. Counts only.
const SITE = "https://www.seebitda.com";
for (const path of ["/likely-to-sell?utm_source=google&utm_medium=cpc", "/likely-to-sell?industry=janitorial-services"]) {
  const s = performance.now();
  const r = await fetch(SITE + path);
  const h = await r.text();
  console.log(`${path}: ${r.status} ${Math.round(performance.now() - s)} ms; rows ${(h.match(/<tr>/g) || []).length - 1}; ` +
    `sign-up prompts ${(h.match(/signup-band/g) || []).length}; radar buttons ${(h.match(/radar-pin/g) || []).length}; ` +
    `sign-in link ${h.includes("/api/auth/google?next=%2Flikely-to-sell") ? "ok" : "missing"}`);
}
