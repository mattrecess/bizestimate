import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Twice an hour (vercel.json): start the GitHub load queue's tick (etl/load_queue.py), which starts the next state
// load when a lane is free. GitHub's own schedule for it fired only every 4-6 hours (Dec 26), leaving the lanes
// idle. Needs GITHUB_DISPATCH_TOKEN and CRON_SECRET, as the daily cron does.
const REPO = process.env.GITHUB_REPO || "mattrecess/bizestimate";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return NextResponse.json({ error: "GITHUB_DISPATCH_TOKEN isn't set" }, { status: 503 });
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/load-queue.yml/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
    body: JSON.stringify({ ref: "main" }),
  });
  return NextResponse.json({ ok: r.status === 204, status: r.status }, { status: r.status === 204 ? 200 : 502 });
}
