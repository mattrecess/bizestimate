// Guides: long-form articles built on SeeBITDA's own data. Listed on /guides, in the pages sitemap and in llms.txt.
export type Guide = { slug: string; title: string; description: string; published: string };

export const GUIDES: Guide[] = [
  {
    slug: "industries-likely-to-sell",
    title: "Which industries have the most businesses likely to sell?",
    description: "Funeral homes, law firms, excavation contractors and dental practices lead: the share of private businesses in each industry showing signs of an upcoming sale, from 5.3 million companies.",
    published: "2026-12-30",
  },
  {
    slug: "find-off-market-businesses",
    title: "How to find off-market businesses to buy: a step-by-step guide",
    description: "Most small businesses that change hands are never listed. How buyers find them: set a buy box, build the list, rank by sale signals, find the owner and reach out.",
    published: "2026-12-30",
  },
];

export const guide = (slug: string) => GUIDES.find((g) => g.slug === slug)!;
