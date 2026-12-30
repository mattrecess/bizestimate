import Link from "next/link";
import Footer from "@/components/Footer";
import { GUIDES } from "@/lib/guides";

export const metadata = {
  title: "Guides: buying, valuing and selling private businesses | SeeBITDA",
  description: "Guides for business buyers, brokers and owners, built on SeeBITDA's data for 5.3 million US private companies.",
  alternates: { canonical: "/guides" },
};

export default function Guides() {
  return (
    <>
      <main className="page guide">
        <h1>Guides</h1>
        <p className="lede">For buyers, brokers and owners of private businesses, built on SeeBITDA&apos;s data for 5.3 million US companies.</p>
        {GUIDES.map((g) => (
          <div key={g.slug} className="section">
            <h2><Link href={`/guides/${g.slug}`}>{g.title}</Link></h2>
            <p>{g.description}</p>
          </div>
        ))}
      </main>
      <Footer />
    </>
  );
}
