import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

// Browser crashes reported by app/error.tsx and app/global-error.tsx: the error message, the first lines of its
// stack, and the page path. No query string, no user details. Capped so a crash loop can't fill the table.
export const dynamic = "force-dynamic";

let ready: Promise<unknown> | null = null;
const table = () => (ready ??= sql`create table if not exists client_errors (id bigserial primary key,
  at timestamptz not null default now(), path text, message text, stack text, digest text, build text)`.catch((e) => { ready = null; throw e; }));

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : null);

export async function POST(req: Request) {
  try {
    const b = await req.json();
    await table();
    const [{ n }] = await sql`select count(*)::int as n from client_errors where at > now() - interval '1 hour'`;
    if (n < 200) {
      const path = clip(b.path, 200)?.split("?")[0] ?? null;
      await sql`insert into client_errors (path, message, stack, digest, build)
        values (${path}, ${clip(b.message, 500)}, ${clip(b.stack, 2000)}, ${clip(b.digest, 100)}, ${clip(process.env.VERCEL_GIT_COMMIT_SHA, 12)})`;
      await sql`delete from client_errors where at < now() - interval '30 days'`;
    }
  } catch { /* reporting must never fail loudly */ }
  return NextResponse.json({ ok: true });
}
