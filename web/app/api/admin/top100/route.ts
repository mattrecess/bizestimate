import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { sql } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { isLaunched, stateSlug } from "@/lib/states";
import { top100Key } from "@/lib/top100";

// The admin's review of the Top 100 page: { action: "hide", id } takes a company off the list (one that isn't a
// private, independent company based in the state); { action: "publish", value } shows the list to search engines (or not).
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const state = isLaunched(body.state) ? String(body.state).toUpperCase() : "OK";
  await sql`create table if not exists top100_hidden (id bigint primary key, hidden_at timestamptz not null default now())`;
  if (body.action === "hide" && /^\d+$/.test(String(body.id))) {
    await sql`insert into top100_hidden (id) values (${String(body.id)}) on conflict do nothing`;
  } else if (body.action === "unhide" && /^\d+$/.test(String(body.id))) {
    await sql`delete from top100_hidden where id = ${String(body.id)}`;
  } else if (body.action === "publish") {
    await sql`insert into etl_state (key, value, updated_at) values (${top100Key(state)}, ${sql.json(body.value ? "true" : "false")}, now())
              on conflict (key) do update set value = excluded.value, updated_at = now()`;
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  revalidateTag("top100");
  revalidatePath(`/${stateSlug(state)}/top-100`);
  return NextResponse.json({ ok: true });
}
