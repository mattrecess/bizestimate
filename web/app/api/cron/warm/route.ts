import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Every 5 minutes (vercel.json): a light request to the list, map, profile and cities endpoints, so their server
// functions and database connections stay awake and the next visitor doesn't wait seconds for a cold start.
// GitHub's keep-warm schedule was meant to do this but ran only every ~6 hours (Dec 26). The changing "warm"
// value skips the CDN cache so each request reaches its function.
const SITE = process.env.SITE_URL || "https://www.seebitda.com";
const PATHS = ["/api/businesses?limit=1", "/api/points?bbox=-97.6,35.4,-97.5,35.5", "/api/businesses/1289747", "/api/cities", "/research", "/likely-to-sell", "/value-my-business"];

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const t = Date.now();
  const results = await Promise.all(PATHS.map(async (p) => {
    const s = Date.now();
    try {
      const r = await fetch(`${SITE}${p}${p.includes("?") ? "&" : "?"}warm=${t}`, { cache: "no-store", signal: AbortSignal.timeout(20000) });
      await r.arrayBuffer();
      return { path: p, status: r.status, ms: Date.now() - s };
    } catch (e) {
      return { path: p, status: 0, ms: Date.now() - s, error: String(e).slice(0, 80) };
    }
  }));
  return NextResponse.json({ ok: results.every((r) => r.status === 200), results });
}
