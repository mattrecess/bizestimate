// After marking listed companies: are big public names gone from the map lists? Names only.
const SITE = process.env.SITE || "https://www.seebitda.com";
const areas = { "Spring/Houston TX": "-95.6,29.6,-95.3,30.15", "Oklahoma City": "-97.7,35.3,-97.3,35.6", "Midland TX": "-102.2,31.9,-101.95,32.1" };
const bad = /EXXON|PHILLIPS 66|OCCIDENTAL|DEVON|EMERSON|ENTERPRISE PRODUCTS|SERVICE CORPORATION INTERNATIONAL/i;
for (const [name, bbox] of Object.entries(areas)) {
  const r = await fetch(`${SITE}/api/businesses?bbox=${bbox}&sort=revenue_desc&t=${Date.now()}`); const j = await r.json();
  const rows = j.results || j.businesses || j.rows || j.items || [];
  console.log(`${name}: ${r.status}, top ${rows.length}; public names in list: ${rows.filter((x) => bad.test(x.name)).map((x) => x.name).join(", ") || "none"}`);
  console.log("   first five:", rows.slice(0, 5).map((x) => x.name).join("; "));
}
