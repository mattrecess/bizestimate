import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { sql } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { findBankers, type BankerResult } from "@/lib/bankers";
import { checkQuota, logSearch } from "@/lib/search-quota";

// Bankers at a company's banks in its city (lib/bankers.ts), saved per bank and city for everyone (90 days).
// GET: what's saved, for signed-in users (emails are contact details). POST: search for the company's banks that
// have nothing saved yet, on the shared web-search allowance (lib/search-quota.ts).
const KEEP_DAYS = 90;

async function table() {
  await sql`create table if not exists banker_lookups (lender_key text not null, city text not null, data jsonb not null,
    fetched_at timestamptz not null default now(), primary key (lender_key, city))`;
}

async function banksOf(id: string) {
  return sql<{ key: string; name: string; city: string; state: string; biz_key: string }[]>`
    select bl.lender_key as key, min(bl.lender) as name, b.city, b.state, b.biz_key from business_lenders bl join businesses b on b.id = bl.business_id
    where b.id = ${id} and coalesce(b.city, '') <> '' group by bl.lender_key, b.city, b.state, b.biz_key order by min(bl.lender) limit 3`;
}

async function saved(banks: { key: string; city: string }[]) {
  if (!banks.length) return [];
  const rows = await sql<{ lender_key: string; city: string; data: BankerResult }[]>`
    select lender_key, city, data from banker_lookups where fetched_at > now() - make_interval(days => ${KEEP_DAYS})
      and (lender_key, lower(city)) in ${sql(banks.map((b) => [b.key, b.city.toLowerCase()]))}`.catch(() => []);
  return rows;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const [user, admin] = await Promise.all([currentUser(), isAdmin()]);
  await table();
  const banks = await banksOf(id);
  const rows = await saved(banks);
  // Names, titles and LinkedIn links for everyone; emails only for signed-in users.
  const signedIn = !!user || admin;
  const results = rows.map((r) => ({ ...r.data, bankers: r.data.bankers.map((b) => ({ ...b, email: signedIn ? b.email ?? null : null })) }));
  return NextResponse.json({ results, pending: banks.length - rows.length, signedIn }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const quota = await checkQuota("bankers");
  if (quota instanceof NextResponse) return quota;
  await table();
  const banks = await banksOf(id);
  const have = new Set((await saved(banks)).map((r) => `${r.lender_key}|${r.city.toLowerCase()}`));
  const todo = banks.filter((b) => !have.has(`${b.key}|${b.city.toLowerCase()}`));
  let found = 0;
  try {
    for (const b of todo) {
      const r = await findBankers(b.name, b.city, b.state);
      found += r.bankers.length;
      await sql`insert into banker_lookups (lender_key, city, data) values (${b.key}, ${b.city.toLowerCase()}, ${sql.json(r)})
        on conflict (lender_key, city) do update set data = excluded.data, fetched_at = now()`;
    }
  } catch (e) {
    console.error("banker search failed", e);
    const credits = /credits/i.test(String(e));
    return NextResponse.json({ error: credits ? "Banker search is temporarily unavailable." : "The search didn't go through. Try again in a minute." }, { status: 502 });
  }
  if (todo.length) await logSearch(quota.userId, banks[0]?.biz_key ?? id, found > 0, "leadership");
  revalidateTag(`biz-${id}`);
  return NextResponse.json({ ok: true, searched: todo.length, found });
}
