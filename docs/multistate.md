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

## Wave 3: Texas (launched Dec 23, 2026)

- 408,563 businesses (938,551 PPP loans; sole proprietors are not listed). Raw-blend typical miss 1.96x, 31% within 1.5x (Oklahoma 1.92x, 33%), on 6,199 businesses with reported revenue.
- Loaded in three pilot runs (`phases`: load 57 min, records 2 h 10 min, reload 50 min). Map: 1,119,686 points across 10 states.
- Database 1.7 GB → 2.8 GB, past the ~2 GB of server memory. Medians stayed close to before (home 33-67 ms, business pages 37-50 ms), but the first read of anything not recently used is slower (a city's list 1-3 s, a sitemap count 28 s before caching).
- Fixed on the way: drop four unused indexes (172 MB); analyze right after the upsert (bank links ran 45 min into a timeout on a first load); SEC lookups 4 at a time under 10 req/s and retries on 5xx; checks.py compared revenue as a float and skipped the index; search page ranks only the 300 biggest matches for broad words; sitemap counts and blocks cached for a day.
- Open: EDGAR's company list stops at 12,100 entries per state (Colorado and Texas filers after "C" are missed); the SEC records for Texas apply on its next reload; slim map_points / ppp_loans before more states.

## Scaling decision (Dec 23)
No slimming: the owner chose to keep all the data and pay for memory instead. Rule: the database server's
memory should hold the whole database (that is what made Oklahoma-only fast). Move up one Supabase compute
size per wave, before loading it: about 3 GB for 10 states now (Large, 8 GB, recommended), about 15-16 GB for
every state (2XL, 32 GB). Check with tools/db_size_check.py (db-probe) after each wave.

## Wave 4 (launched Dec 25, 2026)
Wyoming, South Dakota, North Dakota, Montana, Utah, Mississippi, Kentucky, Alabama, Tennessee, Arizona: about
34 million people, so roughly 600,000 businesses and 1.5-2 GB more database (3.0 GB now). That keeps the whole
database inside the Large server's memory (8 GB; about 6 GB for caching). Smallest states first, to catch any
state-specific problem cheaply. One full pilot run per state (load, records, reload), queued so a run never
overlaps the Oklahoma load and public records (09:10 to about 13:00 UTC). Same gates as before, then ask to launch.
- Loaded Dec 24-25 by the GitHub load queue (etl/load_queue.py), two lanes on the 2XL database.
- Gates (pilot_check, Dec 25): pins on ~100% of businesses, websites 27-35%, raw estimate within 1.5x of reported
  revenue ~32-33% (Oklahoma 34%), public records loaded; owners none yet (as in the other new states).
- Launched Dec 25 after the owner's OK; map rebuilt with tools/launch_map.py.

## Wave 5 (launched Dec 26, 2026: GA NC VA IN WI MN ID WV)
- Gates (pilot_check, Dec 26): pins on ~100%, websites 29-36%, raw estimate within 1.5x of reported revenue
  32-36% (Oklahoma 34%), Form 5500 and founding years loaded. Launched after the owner's OK.
- South Carolina and Nevada held back: SC's pin step downloaded the whole country (a blank state on the first
  row; fixed in geocode.py) and NV failed only the one-city check (Las Vegas; check fixed). Both queued again.
- Dec 26: Ohio and Michigan (wave 6, loaded first) passed the same gates and were launched; the owner OK'd launching
  South Carolina and Nevada too once their reruns pass the gates.
- Dec 26: South Carolina's rerun passed (pins ~100%, websites 33%, raw within 1.5x 37%) and was launched. Nevada's
  reruns failed at the schema step behind the weekly refresh's open transaction (fixed: founded.py commits before
  its lookups; loads skip an unchanged schema); queued again.
- Dec 26: Nevada's rerun passed (schema step skipped as unchanged; one-city check passed; pins ~100%, websites 29%,
  raw within 1.5x 33%) and was launched. Wave 5 complete.

## Wave 6 (launched Dec 28, 2026: CA FL PA NJ WA MD OR CT VT)
- Gates (pilot_check, Dec 27): pins ~100%, websites 31-37%, raw estimate within 1.5x 32-39% (Oklahoma 34%), public
  records loaded. Launched after the owner's OK. New York held for its reload (cancelled at 6h when its runner lost
  the connection to Census; geocode.py now stops after 6 failed batches in a row).

## Wave 7 (launched Dec 28, 2026: NY IL MA NH ME HI RI DE AK): all 50 states live
- Gates (pilot_check, Dec 28): pins ~100%, websites 32-41%, raw estimate within 1.5x 33-40% (Oklahoma 34%), public
  records loaded. Launched after the owner's OK. Database 12 GB on the 2XL server (32 GB memory).
- Dec 28: every launched state's Top 100 published (owner's OK), after public companies matched by name were
  marked public_listed and left out (Exxon had been in Texas's list).
- Dec 28: free state business registrations (etl/state_filings.py, source state_filing; nightly via
  etl/sources.txt, on demand via the State filings workflow). Matched: NY 254K, FL 254K, TX 283K, PA 120K,
  CO 77K, OR 44K, CT 42K businesses. Officers named in NY, FL, PA, CT (TX, CO, OR: dates only). Likely-to-sell
  at 40+: NY 12.4K, FL 14.3K, PA 11.3K, CT 3.5K (were a few hundred). The formation year is founding
  evidence ("State registration"), which also brings those pages back into the sitemap.
