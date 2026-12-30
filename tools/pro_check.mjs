// The Pro page as a signed-out visitor sees it: status, speed, and whether both prices are offered.
const s = performance.now();
const r = await fetch("https://www.seebitda.com/pro");
const h = await r.text();
console.log(`/pro ${r.status} ${Math.round(performance.now() - s)} ms; monthly button ${h.includes("$99/month") ? "yes" : "no"}; ` +
  `annual button ${h.includes("$990/year") ? "yes" : "no"}`);
