import { INDEXNOW_KEY } from "@/lib/site";

// IndexNow key file (https://www.indexnow.org): proves to Bing and the other IndexNow search engines that the
// page lists etl/indexnow.py submits come from this site. The key is public by design.
export const dynamic = "force-static";
export function GET() {
  return new Response(INDEXNOW_KEY, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
