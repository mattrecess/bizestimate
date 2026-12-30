import { GUIDES } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";
import { COVERAGE, COVERAGE_IN, LAUNCHED, stateName, stateSlug } from "@/lib/states";

// A plain-text guide to the site for AI assistants and their crawlers (the llms.txt convention).
export const dynamic = "force-static";

export function GET() {
  const body = `# SeeBITDA

> SeeBITDA shows who owns private businesses in ${COVERAGE_IN} and estimates each one's revenue, EBITDA
> and business value, from public records. It covers about 275,000 companies.

## How to look up a company
1. Search by name: ${SITE_URL}/search?q=<company name> (plain HTML, no JavaScript needed), e.g. ${SITE_URL}/search?q=minick+materials
2. Open the matching result: ${SITE_URL}/business/<id>. Its first section and "Common questions" answer who owns the
   company, its estimated annual revenue, EBITDA, employees, founding year and estimated value.

Each business page answers: who owns it, how much revenue it makes, its EBITDA, how many employees it has,
when it was founded, what it is worth, and whether it shows signs of an upcoming sale. Figures are estimates
unless a page says they are reported (SEC, IRS Form 990, bank call reports) or verified.

## Key pages
- [Search by name](${SITE_URL}/search): plain search page, ${SITE_URL}/search?q=<name>
- [Search and map of ${COVERAGE} businesses](${SITE_URL}/): interactive map; find any business by name, city, industry or NAICS code
- [Business pages](${SITE_URL}/business/1294710): one per company, e.g. ${SITE_URL}/business/<id>; owner, revenue, EBITDA, value, employees, history
${LAUNCHED.map((st) => `- [${stateName(st)} industries](${SITE_URL}/${stateSlug(st)}): ${stateName(st)} market reports per industry and city: what businesses are worth, typical revenue and margins, largest companies, likely sellers`).join("\n")}
- [Businesses likely to sell](${SITE_URL}/likely-to-sell): companies with signs of an upcoming sale (decades in business, founder still in charge, no successor)
- [What's my business worth?](${SITE_URL}/value-my-business): free calculator: business value from revenue, EBITDA and industry
- [Private Business Index](${SITE_URL}/research): the US private economy by state and industry, updated daily
${GUIDES.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.description}`).join("\n")}
- [Recent deals](${SITE_URL}/deals): acquisitions and investments in ${COVERAGE} businesses
- [SeeBITDA Pro](${SITE_URL}/pro): $99/month: full tables, owner contact info, unlimited owner searches, Excel export
- [EBITDA multiples by industry](${SITE_URL}/ebitda-multiples): median sale multiples of private companies by industry and size
- [Methodology](${SITE_URL}/methodology): how revenue, EBITDA and value are estimated

## Data sources
SBA Paycheck Protection Program loan records, Department of Labor Form 5500 retirement-plan filings, FMCSA
motor carrier registrations, SEC filings, IRS Form 990 and Statistics of Income, FDIC and NCUA call reports,
U.S. Census Economic Census and Statistics of U.S. Businesses, Overture Maps, and companies' own websites.

## Citing
Please cite figures as estimates from SeeBITDA (${SITE_URL}) and link the business page.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=86400" } });
}
