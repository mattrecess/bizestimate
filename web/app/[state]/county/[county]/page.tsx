import { notFound } from "next/navigation";
import { CountyPage, countyMetadata } from "@/components/CountyPage";
import { stateBySlug } from "@/lib/states";

export const revalidate = 86400;
export async function generateStaticParams() { return []; }

type P = { params: Promise<{ state: string; county: string }> };
const resolve = (s: string) => { const st = stateBySlug(s); return st && st !== "OK" ? st : null; };

export async function generateMetadata({ params }: P) {
  const p = await params; const st = resolve(p.state);
  return st ? countyMetadata(st, p.county) : { title: "Not found" };
}
export default async function Page({ params }: P) {
  const p = await params; const st = resolve(p.state);
  if (!st) notFound();
  return <CountyPage state={st} county={p.county} />;
}
