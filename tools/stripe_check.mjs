// Is billing live? Signed out, /api/stripe/checkout answers 401 once a Stripe secret key is set,
// 503 {notConfigured} before. Prints status codes only.
const base = "https://www.seebitda.com";
const r = await fetch(`${base}/api/stripe/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
console.log("checkout (signed out):", r.status, r.status === 401 ? "-> Stripe secret key is set" : r.status === 503 ? "-> Stripe NOT configured" : "");
for (const p of ["/pro", "/account"]) { const x = await fetch(base + p, { redirect: "manual" }); console.log(p, x.status); }
const w = await fetch(`${base}/api/stripe/webhook`, { method: "POST", body: "{}" });
console.log("webhook (unsigned):", w.status, "(400 expected)");
