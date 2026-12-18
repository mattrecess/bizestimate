// Public base URL: explicit override, else Vercel's production domain, else local dev.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

// IndexNow key (public by design; also in etl/indexnow.py): app/indexnow.txt serves it.
export const INDEXNOW_KEY = "83a50667a31cf813890968344bdd9737";
