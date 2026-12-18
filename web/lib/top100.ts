// "Oklahoma's 100 most valuable private companies": the businesses with the highest estimated value, leaving out
// what isn't a privately owned, independent Oklahoma company: SEC filers we matched, holding companies and family
// offices (valued off a group's whole 401(k) plan), tribal and public enterprises, hospitals, cooperatives and
// mutual insurers, banks and nonprofits, map-only listings on industry averages, and repeats of the same company.
// What filters can't catch (an unmatched public company, an out-of-state company's division) the admin removes
// on the page (top100_hidden); the list is shown to search engines once the admin publishes it.
import { sql } from "./db";
import { extrasFor, type Extras } from "./extras";

export type TopRow = { id: string; name: string; city: string | null; naics: string | null; industry: string | null;
  owner_name: string | null; est_revenue_mid: string; est_ebitda_mid: string | null; est_value_mid: string; extras?: Extras };

const EXCLUDE_NAME = /\b(NATION|TRIBE|TRIBAL|CASINO|GAMING|COOPERATIVE|CO-OP|MUTUAL|AUTHORITY|BANCORP|BANCORPORATION|BANCSHARES|HOLDINGS?|INTERESTS|FAMILY LIMITED PARTNERSHIP|PROPERTIES)\b/i;

async function tables() {
  await sql`create table if not exists top100_hidden (id bigint primary key, hidden_at timestamptz not null default now())`;
}

export async function topCompanies(): Promise<TopRow[]> {
  await tables();
  const rows = await sql<TopRow[]>`
    select b.id, b.name, b.city, b.naics, b.industry, b.owner_name, b.est_revenue_mid, b.est_ebitda_mid, b.est_value_mid
    from businesses b
    where b.est_value_mid > 0 and not b.is_nonprofit and not b.is_individual
      and coalesce(b.est_method, '') in ('employees', 'retirement_plan', 'fleet', 'verified')
      and not (coalesce(b.naics, '') ~ '^(551|92|813|5221|622|5241)')
      and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ('sec', 'irs990'))
      and not exists (select 1 from top100_hidden h where h.id = b.id)
    order by b.est_value_mid desc limit 300`;
  // The same company under two listings ("CHANDLER USA, INC." / "CHANDLER (U.S.A.), INC."): keep the first.
  const key = (n: string) => n.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !["THE", "INC", "LLC", "CO", "CORP", "USA", "COMPANY"].includes(w)).slice(0, 2).join(" ");
  const seen = new Set<string>();
  const out: TopRow[] = [];
  for (const r of rows) {
    if (EXCLUDE_NAME.test(r.name)) continue;
    const k = key(r.name);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length === 100) break;
  }
  const extras = await extrasFor(out.map((r) => Number(r.id)), null).catch(() => ({} as Record<number, Extras>));
  return out.map((r) => ({ ...r, extras: extras[Number(r.id)] }));
}

export async function top100Published() {
  const [row] = await sql`select value #>> '{}' as v from etl_state where key = 'top100_published'`.catch(() => []);
  return row?.v === "true";
}
