import { notFound } from "next/navigation";
import { CityPage, cityMetadata } from "@/components/StatePages";
import { stateBySlug } from "@/lib/states";

export const revalidate = 86400;
export async function generateStaticParams() { return []; }

type P = { params: Promise<{ state: string; industry: string; city: string }> };
const resolve = (s: string) => { const st = stateBySlug(s); return st && st !== "OK" ? st : null; };

export async function generateMetadata({ params }: P) {
  const p = await params; const st = resolve(p.state);
  return st ? cityMetadata(st, p.industry, p.city) : { title: "Not found" };
}
export default async function Page({ params }: P) {
  const p = await params; const st = resolve(p.state);
  if (!st) notFound();
  return <CityPage state={st} industry={p.industry} city={p.city} />;
}
