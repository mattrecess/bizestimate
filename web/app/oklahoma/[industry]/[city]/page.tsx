import { CityPage, cityMetadata } from "@/components/StatePages";

export const revalidate = 86400;
// None built ahead of time; each page is rendered on its first visit and then served from cache.
export async function generateStaticParams() { return []; }

type P = { params: Promise<{ industry: string; city: string }> };
export async function generateMetadata({ params }: P) { const p = await params; return cityMetadata("OK", p.industry, p.city); }
export default async function Page({ params }: P) { const p = await params; return <CityPage state="OK" industry={p.industry} city={p.city} />; }
