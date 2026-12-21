# Multi-state rollout

Oklahoma is the full listing. Other states are lean: free public records only (PPP, Form 5500, FMCSA,
SBA loans, federal contracts, IRS 990, SEC), no map-only Overture listings, no paid lookups.

A state's businesses are loaded before it is launched. Until it is in `web/lib/launched-states.json`
(default `["OK"]`), it is kept away from search engines and visitors' browsing: not on the map, not in
sitemaps or IndexNow, and its pages carry noindex.

## Gates before a state is launched
1. Size: core tables grow by no more than planned (target: whole rollout under 8 GB).
2. Speed: key pages and APIs no slower than the baseline below.
3. Accuracy: estimates vs reported revenue (990/SEC) no worse than Oklahoma's.
4. Search Console: the previous wave is being indexed, not just crawled.

## Baseline (Dec 21, Oklahoma only)
- Database 879 MB; 181,352 businesses (107,289 map-only); ~4.8 KB per business overall.
- Server response (median): pages 54-121 ms, map/list APIs ~50-90 ms, search ~310 ms.
- Accuracy vs 1,232 reported revenues (mostly nonprofits): blend typical miss 2.08x, 31% within 1.5x.

## Running a state
- Data load workflow (Load PPP data) with state = KS; run it twice on the first load (the Form 5500
  step matches against businesses already in the database).
- Public records workflow with state = KS (free steps only).
