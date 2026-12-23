import { Top100Page, top100Metadata } from "@/components/Top100Page";

export const dynamic = "force-dynamic";   // reads the database; the admin's review shows at once
export async function generateMetadata() { return top100Metadata("OK"); }
export default function Page() { return <Top100Page state="OK" />; }
