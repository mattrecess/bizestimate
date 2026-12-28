import { CountyPage, countyMetadata } from "@/components/CountyPage";

export const revalidate = 86400;
export async function generateStaticParams() { return []; }

type P = { params: Promise<{ county: string }> };
export async function generateMetadata({ params }: P) { return countyMetadata("OK", (await params).county); }
export default async function Page({ params }: P) { return <CountyPage state="OK" county={(await params).county} />; }
