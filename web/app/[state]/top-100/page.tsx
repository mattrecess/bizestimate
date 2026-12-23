import { notFound } from "next/navigation";
import { Top100Page, top100Metadata } from "@/components/Top100Page";
import { stateBySlug } from "@/lib/states";

export const dynamic = "force-dynamic";   // reads the database; the admin's review shows at once

type P = { params: Promise<{ state: string }> };
const resolve = async (params: P["params"]) => { const st = stateBySlug((await params).state); return st && st !== "OK" ? st : null; };

export async function generateMetadata({ params }: P) { const st = await resolve(params); return st ? top100Metadata(st) : { title: "Not found" }; }
export default async function Page({ params }: P) {
  const st = await resolve(params);
  if (!st) notFound();
  return <Top100Page state={st} />;
}
