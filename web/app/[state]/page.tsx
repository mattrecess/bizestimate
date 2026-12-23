import { notFound } from "next/navigation";
import { StateIndex, stateIndexMetadata } from "@/components/StatePages";
import { stateBySlug } from "@/lib/states";

// /texas, /colorado, /new-mexico ...: every launched state but Oklahoma (app/oklahoma). Anything else 404s.
export const revalidate = 86400;
export async function generateStaticParams() { return []; }

type P = { params: Promise<{ state: string }> };
const resolve = async (params: P["params"]) => { const st = stateBySlug((await params).state); return st && st !== "OK" ? st : null; };

export async function generateMetadata({ params }: P) { const st = await resolve(params); return st ? stateIndexMetadata(st) : { title: "Not found" }; }
export default async function Page({ params }: P) {
  const st = await resolve(params);
  if (!st) notFound();
  return <StateIndex state={st} />;
}
