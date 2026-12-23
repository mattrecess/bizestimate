import { StateIndex, stateIndexMetadata } from "@/components/StatePages";

export const revalidate = 86400;
export const dynamic = "force-dynamic";   // not built ahead: it reads the database
export const metadata = stateIndexMetadata("OK");

export default function Industries() {
  return <StateIndex state="OK" />;
}
