// Bankers at a company's bank in its city, for the Banking card: found through Google's listings of LinkedIn
// profiles (titles only, never LinkedIn's pages: "Jane Smith - Commercial Lender - BancFirst | LinkedIn"), kept
// only when the title names the bank; and each one's work email predicted from the bank's own email format,
// learned from staff addresses the bank publishes (a published address that matches a person's name shows the
// format). Nothing is sent to mail servers to test a guess. Three Google searches per bank and city.
import { google, type Result } from "./owner-search";
import { stateName } from "./states";

export type Banker = { name: string; title: string; linkedin: string; email?: string | null };
export type BankerResult = { bank: string; city: string; domain: string | null; format: string | null; bankers: Banker[] };

const SKIP_SITES = /linkedin|facebook|instagram|twitter|x\.com|yelp|fdic|ffiec|bankrate|wikipedia|mapquest|yellowpages|bbb\.org|indeed|glassdoor|zoominfo|dnb\.com|nerdwallet|google/i;
const FORMATS: Record<string, (f: string, l: string) => string> = {
  "first.last": (f, l) => `${f}.${l}`, "flast": (f, l) => f[0] + l, "firstlast": (f, l) => f + l, "f.last": (f, l) => `${f[0]}.${l}`,
  "first_last": (f, l) => `${f}_${l}`, "firstl": (f, l) => f + l[0], "lastf": (f, l) => l + f[0], "first": (f) => f,
};
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["bank", "the", "and", "national", "association", "company", "trust", "inc", "corp", "oklahoma"].includes(w));
const parts = (name: string): [string, string] | null => {
  const w = name.toLowerCase().replace(/[^a-z\s'-]/g, " ").split(/\s+/).filter((x) => x.length > 1 && !["jr", "sr", "ii", "iii", "mba", "cfa", "cpa"].includes(x));
  return w.length >= 2 ? [w[0].replace(/[^a-z]/g, ""), w[w.length - 1].replace(/[^a-z]/g, "")] : null;
};
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };

export async function findBankers(bank: string, city: string, state = "OK"): Promise<BankerResult> {
  const key = words(bank);
  // 1. The bank's own website: the first result that isn't a directory or social site and names the bank.
  const site = await google(`${bank} bank ${stateName(state)} official website`);
  const domain = site.map((r) => ({ host: hostOf(r.url), text: r.text.toLowerCase() }))
    .find((r) => r.host && !SKIP_SITES.test(r.host) && key.some((k) => r.text.includes(k) || r.host!.includes(k)))?.host ?? null;

  // 2. Its bankers in the city, from LinkedIn profile titles as Google lists them.
  const profiles = await google(`site:linkedin.com/in "${bank}" ${city} (lender OR banker OR "loan officer" OR "vice president" OR "market president")`);
  const bankers: Banker[] = [];
  for (const r of profiles.filter((x: Result) => x.kind === "profile")) {
    const segs = r.text.replace(/\s*\|\s*LinkedIn.*$/i, "").split(/\s+[-–—]\s+/);
    if (segs.length < 2) continue;
    const name = segs[0].trim(), title = segs.slice(1).join(" - ").trim();
    if (!parts(name) || name.split(/\s+/).length > 4 || /[@\d]/.test(name)) continue;
    if (!key.some((k) => title.toLowerCase().includes(k))) continue;   // the title must name the bank
    if (!bankers.some((b) => b.name.toLowerCase() === name.toLowerCase())) bankers.push({ name, title: title.slice(0, 90), linkedin: r.url });
    if (bankers.length === 6) break;
  }

  // 3. The bank's email format, from addresses it publishes next to a person's name.
  let format: string | null = null;
  if (domain && bankers.length) {
    const pages = await google(`"@${domain}" ${bank}`);
    const votes: Record<string, number> = {};
    for (const r of pages) {
      const locals = [...r.text.toLowerCase().matchAll(new RegExp(`([a-z0-9._-]+)@${domain.replace(/\./g, "\\.")}`, "g"))].map((m) => m[1]);
      if (!locals.length) continue;
      const names = [...r.text.matchAll(/\b([A-Z][a-z]+)\s+(?:[A-Z]\.\s+)?([A-Z][a-z]+)\b/g)].map((m) => [m[1].toLowerCase(), m[2].toLowerCase()]);
      for (const [f, l] of names) for (const [k, make] of Object.entries(FORMATS)) if (locals.includes(make(f, l))) votes[k] = (votes[k] ?? 0) + 1;
    }
    const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    if (best) format = best[0];
  }
  if (format && domain) for (const b of bankers) { const p = parts(b.name); if (p) b.email = `${FORMATS[format](...p)}@${domain}`; }
  return { bank, city, domain, format, bankers };
}
