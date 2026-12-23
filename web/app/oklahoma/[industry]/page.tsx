import { IndustryPage, industryMetadata } from "@/components/StatePages";

export const revalidate = 86400;
// None built ahead of time; each page is rendered on its first visit and then served from cache.
export async function generateStaticParams() { return []; }

type P = { params: Promise<{ industry: string }> };
export async function generateMetadata({ params }: P) { return industryMetadata("OK", (await params).industry); }
export default async function Page({ params }: P) { return <IndustryPage state="OK" industry={(await params).industry} />; }
