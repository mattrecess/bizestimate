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

## Wave 1: Kansas and Arkansas (launched Dec 21, 2026)
- Pilot: KS 51,774 and AR 42,227 businesses; database 879 → 941 MB (about 0.7 KB per business).
- Accuracy vs reported revenues (raw blend): KS 1.91x, AR 1.90x typical miss, against Oklahoma's 1.92x.
- Speed after launch: pages and APIs within the baseline; Wichita and Little Rock map pins load as fast as Oklahoma City's.
- Launched by adding them to web/lib/launched-states.json, then `tools/launch_map.py` (DB probe) to rebuild the map
  and submit pages to IndexNow, and `tools/launch_check.mjs` (UX test) to confirm map, search and indexable pages.
- Still to do: owner names from free records (Form 5500, IRS 990 officers), /kansas and /arkansas landing pages,
  and the map's opening view (still centred on Oklahoma).

## Wave 2: Missouri, Iowa, Nebraska, Colorado, Louisiana, New Mexico (loaded Dec 22, 2026; hidden until launch)

| State | Businesses | Raw-blend typical miss | Within 1.5x |
|---|---|---|---|
| OK (reference) | 181,352 | 1.92x | 33% |
| CO | 126,567 | 1.81x | 35% |
| MO | 100,945 | 1.89x | 33% |
| LA | 82,083 | 2.00x | 30% |
| IA | 58,409 | 1.98x | 31% |
| NE | 43,285 | 2.04x | 30% |
| NM | 24,752 | 1.85x | 33% |

- Database 941 MB → 1.8 GB (businesses table 1.07 GB). Site speed unchanged while hidden (home 35 ms, business pages 34–36 ms, search 367 ms medians).
- One state per pilot run: GitHub's 6-hour job limit. Colorado took 5 h 20 min, 3 h 45 min of it in etl/contracts.py making USAspending lookups one at a time; those now run 6 at once (Louisiana: 11.5 min).
- Pilot runs queue in the `etl` group with the nightly load; a newer pending run cancels an older pending one, so start the next state only when nothing is pending.
