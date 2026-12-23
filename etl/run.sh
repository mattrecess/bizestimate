#!/usr/bin/env bash
# Full pipeline for one state:  DATABASE_URL=... ./etl/run.sh OK [--addresses]
set -euo pipefail
cd "$(dirname "$0")/.."
STATE="${1:-OK}"; GEO_FLAG="${2:-}"
PY="${PYTHON:-python3}"
export ETL_STATE="$STATE"   # state-specific figures (etl/states.py current())
# Oklahoma is the full listing. Every other state is a lean listing from free public records only:
# no map-only (Overture) businesses, no website or owner lookups, and no paid services at all. The
# paid keys are removed for those runs so nothing in the pipeline can spend money on them.
FULL=0; [ "$STATE" = "OK" ] && FULL=1
if [ "$FULL" = 0 ]; then
  echo "Lean load for $STATE: free public records only (no paid lookups, no map-only listings)"
  unset ANTHROPIC_API_KEY SERPER_API_KEY GEOCODIO_API_KEY PDL_API_KEY
fi
mkdir -p data/cache   # cached between runs by the workflow
"$PY" etl/migrate.py
"$PY" etl/margins.py --fetch || echo "IRS margins unavailable; using the last saved ones or sector defaults"
"$PY" etl/adjust.py --fetch --state "$STATE" || echo "Inflation/growth figures unavailable; using built-in CPI"
"$PY" etl/size_factors.py --fetch || echo "Size figures unavailable; using industry averages"
# Early: it only needs businesses already in the database, so headcounts land within minutes.
"$PY" etl/form5500.py --state "$STATE" || echo "Form 5500 step failed (non-fatal)"
# Public records (nonprofits, banks, SEC, SBA loans, contracts, DOT, years in business) are refreshed by
# the Public records workflow (enrich.yml), which runs daily; the load uses what it has saved. Running
# them here too re-downloaded everything first and pushed the load past GitHub's 6-hour limit (Oct 31).
"$PY" etl/benchmarks.py --fetch --state "$STATE" || echo "Using sector-default benchmarks"
# PPP_REUSE=1 (pilot second pass): reuse this state's PPP rows from earlier in the same job.
if [ "${PPP_REUSE:-0}" = 1 ] && [ -s "data/ppp_$(echo "$STATE" | tr A-Z a-z).csv" ]; then
  echo "Reusing data/ppp_$(echo "$STATE" | tr A-Z a-z).csv"
else
  "$PY" etl/download_ppp.py --state "$STATE"
fi
"$PY" etl/build.py --state "$STATE"
"$PY" etl/geocode.py $GEO_FLAG
if [ "$FULL" = 1 ]; then
  "$PY" etl/places_only.py --state "$STATE" || echo "places-only step failed (non-fatal)"
  "$PY" etl/websites.py || echo "website check failed (non-fatal)"
  "$PY" etl/owners.py || echo "owner scan failed (non-fatal)"
  "$PY" etl/owners_ai.py || echo "AI owner lookup failed (non-fatal)"
  "$PY" etl/owners_search.py || echo "search owner lookup failed (non-fatal)"
fi
"$PY" etl/diagnose.py --state "$STATE" || echo "diagnose failed (non-fatal)"
"$PY" etl/load.py --state "$STATE"
"$PY" etl/checks.py --state "$STATE"
