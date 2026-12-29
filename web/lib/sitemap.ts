export const PER_SITEMAP = 25_000; // URLs per child sitemap (Google's limit is 50k)

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function xml(body: string) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
    // Vercel's CDN keeps it a day (it ignored s-maxage on these dynamic routes: every fetch was a MISS, Dec 29).
    headers: { "Content-Type": "application/xml", "Cache-Control": "public, s-maxage=86400",
      "Vercel-CDN-Cache-Control": "max-age=86400, stale-while-revalidate=86400" },
  });
}

export const urlset = (urls: string[]) =>
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join("")}</urlset>`;
