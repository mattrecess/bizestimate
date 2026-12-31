// Sign-in path a new visitor takes: does /api/auth/google hand off to Google correctly, and does /api/me answer? Status only.
const SITE = "https://www.seebitda.com";
const r = await fetch(`${SITE}/api/auth/google?next=%2Flikely-to-sell`, { redirect: "manual" });
const loc = r.headers.get("location") || "";
const u = loc ? new URL(loc) : null;
console.log(`/api/auth/google ${r.status} -> ${u ? u.host + u.pathname : "none"}; redirect_uri ${u?.searchParams.get("redirect_uri")}; client_id set ${!!u?.searchParams.get("client_id")}; cookie set ${!!r.headers.get("set-cookie")}`);
if (loc) { const g = await fetch(loc, { redirect: "manual" }); console.log(`Google consent page: ${g.status}`); }
const me = await (await fetch(`${SITE}/api/me`)).json();
console.log("/api/me signInAvailable:", me.signInAvailable);
