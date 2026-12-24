// Rough enterprise value: EBITDA x a typical sale multiple for a company of that size, adjusted
// for its industry. Multiples rise with size (small owner-run firms sell for 2-3x, $10M+ EBITDA
// companies for 7x+), following the published averages of business-broker and private-equity deal
// surveys (BizBuySell Insight, Pepperdine Private Capital Markets, GF Data). A rough guide only.
// Checked against 2026 figures: BizBuySell main-street sales ~2.6-2.7x SDE (owner's earnings, so a
// higher multiple of EBITDA); GF Data's $10-25M enterprise-value deals ~5.9x and PE deals overall ~7x.
// Sales the admin records (/admin) show actual vs. modelled multiples, to tune these over time.

import multiples from "./multiples.json";

type Num = string | number | null | undefined;

// EBITDA floor of each band -> typical multiple.
export const SIZE = multiples.size as [number, number][];

// Industry adjustments by NAICS prefix (longest wins), relative to the typical small private company.
// Rebuilt Oct 2026 from First Page Sage's meta-analysis of private M&A deals by industry and size
// (Jan 2025 report, deals Q3 2022-Q1 2025): each industry's average multiple over the all-industry
// median in the $0-1M and $1-3M EBITDA bands, pulled part-way toward 1 where those deal samples are
// thin. Damodaran's US EV/EBITDA by sector (Jan 2026; public companies) was used only to check the
// ranking. Industries neither covers (retail, restaurants, wholesale, personal and building services)
// keep the broker-survey adjustments used before.
// Values live in multiples.json (shared with the data load, which stores each business's value).
export const INDUSTRY = multiples.industry as [string, number][];

export type Valuation = { low: number; mid: number; high: number; multiple: number };

/** The typical multiple for a company with this much EBITDA, before any industry adjustment. */
export function sizeMultiple(ebitda: number) {
  let size = SIZE[0][1];
  for (const [floor, m] of SIZE) if (ebitda >= floor) size = m;
  return size;
}

/** The industry adjustment for a NAICS code (longest matching prefix), 1 when none applies. */
export function industryFactor(naics: string | null | undefined) {
  let adj = 1;
  let len = 0;
  for (const [prefix, f] of INDUSTRY) {
    if (naics?.startsWith(prefix) && prefix.length > len) { adj = f; len = prefix.length; }
  }
  return adj;
}

// No business is valued below this multiple of EBITDA (the owner's floor, Nov 4; etl/map_tables.py too).
export const MIN_MULTIPLE = 3;

export function multipleFor(naics: string | null | undefined, ebitda: number) {
  return Math.max(MIN_MULTIPLE, Math.round(sizeMultiple(ebitda) * industryFactor(naics) * 10) / 10);
}

/** Null when a sale value doesn't apply: nonprofits, banks, public companies, or no positive EBITDA.
 *  est_value_mid, when given, is the value the data load stored (it includes industry multiples set in
 *  /admin/industries) and wins over this file's multiples. */
export function estimateValue(b: {
  naics?: string | null; est_ebitda_low?: Num; est_ebitda_mid?: Num; est_ebitda_high?: Num;
  is_nonprofit?: boolean | null; est_method?: string | null; public_company?: boolean; est_value_mid?: Num;
}): Valuation | null {
  const mid = Number(b.est_ebitda_mid);
  if (!Number.isFinite(mid) || mid <= 0 || b.is_nonprofit || b.public_company) return null;
  if (b.naics?.startsWith("5221") || b.naics?.startsWith("813")) return null;
  const stored = Number(b.est_value_mid);
  const multiple = Math.max(MIN_MULTIPLE, stored > 0 ? Math.round((stored / mid) * 10) / 10 : multipleFor(b.naics, mid));
  const low = Number(b.est_ebitda_low) || mid * 0.8;
  const high = Number(b.est_ebitda_high) || mid * 1.2;
  // Wider than the EBITDA range: the multiple itself varies a turn or two either way.
  return { low: low * multiple * 0.8, mid: mid * multiple, high: high * multiple * 1.2, multiple };
}
