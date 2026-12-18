// Try the banker finder (web/lib/bankers.ts) on a couple of banks and cities; names and titles only in the log
// (bankers' professional listings), emails shown masked.
import { findBankers } from "../web/lib/bankers.ts";
for (const [bank, city] of [["BancFirst", "Oklahoma City"], ["Arvest Bank", "Tulsa"]]) {
  try {
    const r = await findBankers(bank, city);
    console.log(`${bank} / ${city}: site ${r.domain ?? "?"}, email format ${r.format ?? "unknown"}, ${r.bankers.length} bankers`);
    for (const b of r.bankers) console.log(`  ${b.name} | ${b.title} | email ${b.email ? b.email.replace(/^[^@]+/, "***") : "-"}`);
  } catch (e) { console.log(`${bank}: ERROR ${String(e).slice(0, 300)}`); }
}
