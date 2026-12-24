import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { isPro } from "@/lib/plan";
import { PRO_PRICE } from "@/lib/reveals";

// Premiums, insurance brokers and their commissions from the employer's Form 5500 Schedule A filings.
// Pro users (and the admin) only; loaded on click, never with the page.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const [user, admin] = await Promise.all([currentUser(), isAdmin()]);
  if (!user && !admin) return NextResponse.json({ error: "Sign in to see brokers and premiums.", signIn: true }, { status: 401 });
  if (!admin && !isPro(user?.plan)) {
    return NextResponse.json({ error: "Brokers and premiums are part of SeeBITDA Pro.", pro: false, price: PRO_PRICE }, { status: 402 });
  }
  const [row] = await sql`select s.data from business_sources s join businesses b on b.biz_key = s.biz_key
                          where b.id = ${id} and s.source = 'benefits_brokers'`;
  return NextResponse.json(row?.data ?? { contracts: [], brokers: [] }, { headers: { "Cache-Control": "private, no-store" } });
}
