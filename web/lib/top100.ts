// "<State>'s 100 most valuable private companies": the businesses with the highest estimated value, leaving out
// what isn't a privately owned, independent company based in the state: SEC filers we matched, holding companies and family
// offices (valued off a group's whole 401(k) plan), tribal and public enterprises, hospitals, cooperatives and
// mutual insurers, banks and nonprofits, map-only listings on industry averages, and repeats of the same company.
// What filters can't catch (an unmatched public company, an out-of-state company's division) the admin removes
// on the page (top100_hidden); the list is shown to search engines once the admin publishes it.
import { unstable_cache } from "next/cache";
import { sql } from "./db";
import { extrasFor, type Extras } from "./extras";

export type TopRow = { id: string; name: string; city: string | null; naics: string | null; industry: string | null;
  owner_name: string | null; est_revenue_mid: string; est_ebitda_mid: string | null; est_value_mid: string; extras?: Extras };

const EXCLUDE_NAME = /\b(NATION|TRIBE|TRIBAL|CASINO|GAMING|COOPERATIVE|CO-OP|MUTUAL|AUTHORITY|BANCORP|BANCORPORATION|BANCSHARES|HOLDINGS?|INTERESTS|FAMILY LIMITED PARTNERSHIP|PROPERTIES|BRANCH|TEAMSTERS|BROTHERHOOD|UNION|B\.V\.|GMBH|S\.A\.|NORTH AMERICA|US COMPANY|BOYS'? HOME)\b|\(U\.?S\.?A?\.?\)/i;

// Public companies (etl/public_companies.py: everything with a US stock ticker), by the first two significant
// words of the name, so a listed parent's subsidiary under a slightly different name drops out too
// ("Spirit Aerosystems Incorporated" / "SPIRIT AEROSYSTEMS HOLDINGS"). Kept in step with key() there.
const SKIP = new Set(["THE", "INC", "LLC", "CO", "CORP", "CORPORATION", "USA", "COMPANY", "INCORPORATED", "LTD", "PLC", "HOLDINGS",
  "HOLDING", "GROUP", "LP", "SA", "NV", "AG", "SE"]);
export const publicKey = (name: string) => {
  const w = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter((x) => x.length > 1 && !SKIP.has(x));
  return w.length >= 2 ? w.slice(0, 2).join(" ") : (w[0]?.length >= 4 ? w[0] : null);
};
// Compared without spaces too: the SEC lists "ExxonMobil" (key EXXONMOBIL) while its 401(k) filing says
// "Exxon Mobil Corporation" (EXXON MOBIL), which put Exxon in Texas's Top 100 (Dec 28).
async function publicKeys(): Promise<Set<string>> {
  const rows = await sql<{ key: string }[]>`select key from public_companies`.catch(() => [] as { key: string }[]);
  return new Set(rows.flatMap((r) => [r.key, r.key.replace(/ /g, "")]));
}
const isListed = (listed: Set<string>, name: string) => {
  const pk = publicKey(name);
  return !!pk && (listed.has(pk) || listed.has(pk.replace(/ /g, "")));
};

async function tables() {
  await sql`create table if not exists top100_hidden (id bigint primary key, hidden_at timestamptz not null default now())`;
}

// One state's companies only.
// Cached a day (the ranking took ~4 s per visit, 22 s for New York); the admin's hide and publish clear it (revalidateTag "top100").
export const topCompanies = unstable_cache(async (state: string = "OK") => topCompaniesUncached(state), ["top100-companies"],
  { revalidate: 86400, tags: ["top100"] });

async function topCompaniesUncached(state = "OK"): Promise<TopRow[]> {
  await tables();
  const rows = await sql<TopRow[]>`
    select b.id, b.name, b.city, b.naics, b.industry, b.owner_name, b.est_revenue_mid, b.est_ebitda_mid, b.est_value_mid
    from businesses b
    where b.state = ${state} and b.est_value_mid > 0 and not b.is_nonprofit and not b.is_individual
      and coalesce(b.est_method, '') in ('employees', 'retirement_plan', 'fleet', 'verified')
      and not (coalesce(b.naics, '') ~ '^(551|92|813|5221|622|5241)')
      and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ('sec', 'public_listed', 'irs990'))
      and not exists (select 1 from top100_hidden h where h.id = b.id)
    order by b.est_value_mid desc limit 500`;
  const listed = await publicKeys();
  // The same company under two listings ("CHANDLER USA, INC." / "CHANDLER (U.S.A.), INC."): keep the first.
  const key = (n: string) => n.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !["THE", "INC", "LLC", "CO", "CORP", "USA", "COMPANY"].includes(w)).slice(0, 2).join(" ");
  const seen = new Set<string>();
  const out: TopRow[] = [];
  for (const r of rows) {
    if (EXCLUDE_NAME.test(r.name)) continue;
    if (isListed(listed, r.name)) continue;
    const k = key(r.name);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length === 100) break;
  }
  const extras = await extrasFor(out.map((r) => Number(r.id)), null).catch(() => ({} as Record<number, Extras>));
  return out.map((r) => ({ ...r, extras: extras[Number(r.id)] }));
}

// Each state's list is published separately, after the admin's review (Oklahoma keeps its original key).
export const top100Key = (state = "OK") => (state.toUpperCase() === "OK" ? "top100_published" : `top100_published_${state.toUpperCase()}`);
export async function top100Published(state = "OK") {
  const [row] = await sql`select value #>> '{}' as v from etl_state where key = ${top100Key(state)}`.catch(() => []);
  return row?.v === "true";
}

// "Top 100 owners likely to sell" (a Pro list, app/oklahoma/likely-sellers): companies with a known owner, over
// $1M estimated revenue and a likely-to-sell score of 40+ (etl/enrich.py sell_signals), with the same leave-outs
// as the Top 100; highest score first, then the most valuable.
export type SellerRow = { id: string; name: string; city: string | null; naics: string | null; industry: string | null;
  owner_name: string; est_revenue_mid: string; est_value_mid: string | null; sell_score: number; sell_signals: string[] | null;
  founded: number | null };

export async function likelySellers(state = "OK"): Promise<SellerRow[]> {
  const rows = await sql<SellerRow[]>`
    select b.id, b.name, b.city, b.naics, b.industry, b.owner_name, b.est_revenue_mid, b.est_value_mid,
           (to_jsonb(b) ->> 'sell_score')::int as sell_score, to_jsonb(b) -> 'sell_signals' as sell_signals,
           (select min((s.data ->> 'year')::int) from business_sources s where s.biz_key = b.biz_key and s.source = 'founded'
              and (s.data ->> 'year') ~ '^[0-9]{4}$') as founded
    from businesses b
    where b.state = ${state} and coalesce(b.owner_name, '') <> '' and (to_jsonb(b) ->> 'sell_score')::int >= 40 and b.est_revenue_mid >= 1000000
      and not b.is_nonprofit and not b.is_individual and coalesce(b.est_method, '') <> 'branch'
      and not (coalesce(b.naics, '') ~ '^(551|92|813|5221|622|5241)')
      and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ('sec', 'public_listed', 'irs990'))
    order by (to_jsonb(b) ->> 'sell_score')::int desc, b.est_value_mid desc nulls last limit 500`;
  const listed = await publicKeys();
  const out: SellerRow[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (EXCLUDE_NAME.test(r.name)) continue;
    if (isListed(listed, r.name)) continue;
    const k = r.name.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 2).join(" ");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length === 100) break;
  }
  return out;
}
