import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";
import { isLaunched } from "@/lib/states";

export const dynamic = "force-dynamic";

// The location filter's choices for one launched state: its counties and cities, with business counts.
// They change only with the overnight load, so each state's lists are kept a day.
const places = unstable_cache(async (state: string) => {
  const [counties, cities] = await Promise.all([
    sql`select county, count(*)::int as count from businesses
        where state = ${state} and coalesce(county, '') <> '' group by county having count(*) >= 5 order by county`,
    sql`select city, count(*)::int as count from businesses
        where state = ${state} and coalesce(city, '') <> '' group by city having count(*) >= 10 order by city`,
  ]);
  return { counties, cities };
}, ["places-st"], { revalidate: 86400 });

export async function GET(req: NextRequest) {
  const st = (req.nextUrl.searchParams.get("state") ?? "").toUpperCase();
  if (!isLaunched(st)) return NextResponse.json({ counties: [], cities: [] });
  return NextResponse.json(await places(st), { headers: { "Cache-Control": "public, s-maxage=86400" } });
}
