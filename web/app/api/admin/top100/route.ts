import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

// The admin's review of the Top 100 page: { action: "hide", id } takes a company off the list (one that isn't a
// private, independent Oklahoma company); { action: "publish", value } shows the list to search engines (or not).
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  await sql`create table if not exists top100_hidden (id bigint primary key, hidden_at timestamptz not null default now())`;
  if (body.action === "hide" && /^\d+$/.test(String(body.id))) {
    await sql`insert into top100_hidden (id) values (${String(body.id)}) on conflict do nothing`;
  } else if (body.action === "unhide" && /^\d+$/.test(String(body.id))) {
    await sql`delete from top100_hidden where id = ${String(body.id)}`;
  } else if (body.action === "publish") {
    await sql`insert into etl_state (key, value, updated_at) values ('top100_published', ${sql.json(body.value ? "true" : "false")}, now())
              on conflict (key) do update set value = excluded.value, updated_at = now()`;
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  revalidatePath("/oklahoma/top-100");
  return NextResponse.json({ ok: true });
}
