#!/usr/bin/env bash
# Runs the ETL end to end on fake fixture rows against $DATABASE_URL, offline.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PY="${PYTHON:-python3}"; [[ "$PY" == */* ]] && PY="$(cd "$(dirname "$PY")" && pwd)/$(basename "$PY")"
WORK="$(mktemp -d)"
cp -r "$HERE/../../etl" "$HERE/../../db" "$WORK/"
mkdir -p "$WORK/data" "$WORK/fixture" "$WORK/web/lib"
cp "$HERE/../../web/lib/multiples.json" "$HERE/../../web/lib/launched-states.json" "$WORK/web/lib/"
cp "$HERE/fixture_ppp.csv" "$WORK/fixture/"
# Fake ZIP centroids so geocode.py needs no network.
printf 'GEOID\tALAND\tAWATER\tALAND_SQMI\tAWATER_SQMI\tINTPTLAT\tINTPTLONG   \n73102\t1\t0\t1\t0\t35.4700\t-97.5200\n74103\t1\t0\t1\t0\t36.1550\t-95.9930\n73069\t1\t0\t1\t0\t35.2200\t-97.4400\n73034\t1\t0\t1\t0\t35.6700\t-97.4500\n' > "$WORK/data/zcta_gazetteer.txt"
cd "$WORK"
export OVERTURE=0   # keep the smoke test offline
"$PY" etl/download_ppp.py --state OK --local fixture
"$PY" etl/build.py --state OK
"$PY" etl/geocode.py
"$PY" etl/load.py --state OK

# A second, lean state on top of Oklahoma: Oklahoma's rows, industry figures, learned corrections,
# comparables and map points must come through untouched, and the pilot state stays off the map.
psql "$DATABASE_URL" -qtAc "insert into industry_calibration (naics_prefix, segment, revenue_factor, n, typical_miss) values ('9999', 'smoke', 1.23, 9, 1.1)"
q() { psql "$DATABASE_URL" -qtAc "$1"; }
before="$(q "select count(*), (select count(*) from industry_benchmarks), (select count(*) from business_comps), (select count(*) from map_points) from businesses where state = 'OK'")"
sed -e 's/,OK,/,KS,/g' -e 's/73102/66603/g' -e 's/74103/67202/g' -e 's/73069/66044/g' -e 's/73034/66502/g' -e 's/^9/8/' \
    "$HERE/fixture_ppp.csv" > "$WORK/fixture/ppp_ks.csv"
rm "$WORK/fixture/fixture_ppp.csv"
printf '66603\t1\t0\t1\t0\t39.0500\t-95.6800\n67202\t1\t0\t1\t0\t37.6900\t-97.3300\n66044\t1\t0\t1\t0\t38.9700\t-95.2400\n66502\t1\t0\t1\t0\t39.1900\t-96.5800\n' >> "$WORK/data/zcta_gazetteer.txt"
"$PY" etl/download_ppp.py --state KS --local fixture
"$PY" etl/build.py --state KS
"$PY" etl/geocode.py
"$PY" etl/load.py --state KS
after="$(q "select count(*), (select count(*) from industry_benchmarks), (select count(*) from business_comps c join businesses b on b.id = c.id where b.state = 'OK'), (select count(*) from map_points) from businesses where state = 'OK'")"
echo "Oklahoma before KS load: $before   after: $after"
[ "$before" = "$after" ] || { echo "FAIL: Oklahoma changed by the KS load"; exit 1; }
[ "$(q "select count(*) from businesses where state = 'KS'")" -gt 0 ] || { echo "FAIL: no KS businesses"; exit 1; }
[ "$(q "select count(*) from industry_calibration where naics_prefix = '9999'")" = 1 ] || { echo "FAIL: calibration overwritten"; exit 1; }
[ "$(q "select count(*) from map_points p join businesses b on b.id = p.id where b.state = 'KS'")" = 0 ] || { echo "FAIL: pilot state on the map"; exit 1; }
[ "$(q "select count(distinct state) from industry_benchmarks_state")" = 2 ] || { echo "FAIL: per-state industry figures"; exit 1; }
q "select state, count(*), round(avg(est_revenue_mid)) from businesses group by 1 order by 1"
echo "OK: $WORK"
