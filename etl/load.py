"""Load data/businesses.csv, data/loans.csv and benchmarks into Postgres (e.g. Supabase).

    DATABASE_URL=postgresql://... python etl/load.py --state OK

Businesses are listed at their geocoded street address, or at their ZIP when the address couldn't be
matched (shown as an approximate location); sole proprietors are never listed.
Re-running updates that state's businesses in place (matched on biz_key), so their ids,
and therefore their page URLs, stay the same; businesses no longer in the data are removed.
"""
import argparse
import csv
import os
import re
import time
import urllib.request
from urllib.parse import unquote, urlparse

import psycopg

import enrich
import headcount_estimates
from benchmarks import load_benchmarks
import calibration
import industry_reference
import map_tables
import records_only
import states

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
DATA_DIR = os.path.join(ROOT, "data")

BIZ_COLS = [
    "biz_key", "name", "address", "city", "state", "zip", "county", "naics", "naics_recorded", "industry",
    "business_type", "is_individual", "is_nonprofit", "jobs_reported", "lat", "lon",
    "geo_precision", "est_payroll", "est_revenue_low", "est_revenue_mid", "est_revenue_high",
    "est_ebitda_low", "est_ebitda_mid", "est_ebitda_high", "est_revenue_by_employees", "est_revenue_by_payroll",
    "est_method", "est_confidence", "total_ppp_amount", "website", "owner_name", "owner_title", "owner_source",
    "source", "est_ebitda_margin", "est_inflation", "est_growth", "parent_key", "parent_name",
    "phone", "site_phone", "site_email", "contact_page", "est_calibration", "est_growth_rate", "est_tilt", "chain_locations",
    "est_employees", "est_count_year", "est_rpe",
]
LOAN_COLS = ["loan_number", "biz_key", "draw", "date_approved", "amount", "payroll_proceed",
             "forgiveness_amount", "loan_status", "lender", "jobs_reported"]


def rows(path, cols):
    with open(path, newline="") as f:
        for r in csv.DictReader(f):
            yield [r.get(c) or None for c in cols]


def database_url():
    """Read DATABASE_URL, trim copy-paste debris, and print its shape (never the password)."""
    url = os.environ["DATABASE_URL"].strip().strip('"').strip("'").strip()
    # Supabase shows the password slot as [YOUR-PASSWORD]; the brackets are often left in.
    m = re.match(r"^(\w+://[^:/@]+:)\[(.*)\](@.*)$", url)
    if m:
        print("Note: removed [ ] around the password in DATABASE_URL", flush=True)
        url = m.group(1) + m.group(2) + m.group(3)
    try:
        u = urlparse(url)
        pw = unquote(u.password or "")
        flags = [name for name, bad in [
            ("brackets", "[" in pw or "]" in pw),
            ("placeholder text", "YOUR-PASSWORD" in pw.upper()),
            ("whitespace", any(c.isspace() for c in pw)),
            ("non-alphanumeric chars", not pw.isalnum()),
        ] if bad]
        print(f"DB: user={u.username} host={u.hostname} port={u.port} db={u.path.lstrip('/')} "
              f"password_length={len(pw)} issues={flags or 'none'}", flush=True)
    except ValueError as e:
        print(f"DATABASE_URL is not a valid URL: {e}", flush=True)
    return url


SCHEMA_KEY = "schema_sha256"


def schema_unchanged(cur, schema):
    """Whether db/schema.sql, exactly as it is now, was already applied. Its `alter table`s need an exclusive lock
    that any open transaction on businesses blocks (Dec 26: Nevada and Florida failed waiting over an hour behind
    the weekly refresh), so a load skips them when nothing in the file changed."""
    import hashlib
    try:
        return enrich.state_get(cur, SCHEMA_KEY, "") == hashlib.sha256(schema.encode()).hexdigest()
    except psycopg.Error:
        cur.connection.rollback()
        return False


def schema_done(cur, schema):
    import hashlib
    enrich.state_set(cur, SCHEMA_KEY, hashlib.sha256(schema.encode()).hexdigest())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    state = ap.parse_args().state.upper()

    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        # The database's default statement limit is sized for page requests; a load that touches
        # every row (e.g. after new columns are added) needs longer. Readers aren't blocked meanwhile.
        cur.execute("set statement_timeout = '45min'")
        # Schema changes need a brief exclusive lock; if another job holds the table, retry in short
        # attempts rather than queue page requests behind a long wait.
        with open(os.path.join(ROOT, "db", "schema.sql")) as f:
            schema = f.read()
        unchanged = schema_unchanged(cur, schema)
        conn.commit()
        if unchanged:
            print("Schema: unchanged since last applied; skipped", flush=True)
        for attempt in range(1, 61):
            if unchanged:
                break
            try:
                with conn.transaction():
                    cur.execute("set local lock_timeout = '5s'")
                    cur.execute(schema)
                schema_done(cur, schema)
                break
            except (psycopg.errors.LockNotAvailable, psycopg.errors.DeadlockDetected) as e:
                if attempt == 60:
                    raise
                print(f"Schema: table busy ({type(e).__name__}), retrying", flush=True)
                time.sleep(30)
        # Commit now: schema changes lock the table, and the load below runs in one long transaction
        # that would otherwise hold that lock (blocking pages and other jobs) until it finishes.
        conn.commit()

        # Industry figures prefer the loading state's own Census numbers, so they're kept per state.
        # industry_benchmarks stays Oklahoma's (the site's original table, read in many places); every
        # state, Oklahoma included, also gets its own rows in industry_benchmarks_state.
        bench_rows = [(p, b["label"], b["payroll_to_revenue"], b["revenue_per_employee"],
                       b["ebitda_margin"], b["source"]) for p, b in load_benchmarks().items()]
        if state == "OK":
            cur.execute("delete from industry_benchmarks")
            cur.executemany("insert into industry_benchmarks values (%s,%s,%s,%s,%s,%s)", bench_rows)
        cur.execute("""create table if not exists industry_benchmarks_state (state text not null, naics_prefix text not null,
                         label text, payroll_to_revenue numeric, revenue_per_employee numeric, ebitda_margin numeric,
                         source text, primary key (state, naics_prefix))""")
        cur.execute("delete from industry_benchmarks_state where state = %s", (state,))
        cur.executemany("insert into industry_benchmarks_state values (%s,%s,%s,%s,%s,%s,%s)",
                        [(state, *r) for r in bench_rows])

        cur.execute(f"create temp table stage_biz ({', '.join(c + ' text' for c in BIZ_COLS)})")
        with cur.copy(f"copy stage_biz ({', '.join(BIZ_COLS)}) from stdin") as cp:
            for r in rows(os.path.join(DATA_DIR, "businesses.csv"), BIZ_COLS):
                cp.write_row(r)
        # Calibration updates staged rows one by one: without this index each update scanned the whole
        # table (180k x 180k rows), which kept a load running for hours and starved the site.
        cur.execute("create index on stage_biz (biz_key)")
        # Businesses pinned at their own geocoded street address are listed as is. Companies whose
        # address the Census couldn't match are listed at their ZIP (a jittered point, shown as an
        # approximate location). Sole proprietors are never listed.
        cur.execute("delete from stage_biz where geo_precision is null "
                    "or geo_precision not in ('rooftop', 'place', 'building', 'address', 'zip') "
                    "or lower(coalesce(is_individual, '')) in ('true', 't') "
                    "or (geo_precision <> 'zip' and coalesce(address, '') = '')")
        print(f"skipped (sole proprietors or no location): {cur.rowcount:,}")
        extra = records_only.stage(cur, state, BIZ_COLS)
        with cur.copy(f"copy stage_biz ({', '.join(BIZ_COLS)}) from stdin") as cp:
            for r in extra:
                cp.write_row([None if r[c] in ("", None) else str(r[c]) for c in BIZ_COLS])
        # Industry code corrections (/admin/naics) for listings build.py didn't make (map listings, filings):
        # PPP businesses already have theirs, applied before their estimate.
        try:
            with conn.transaction():
                cur.execute("""
                    update stage_biz s set naics_recorded = coalesce(s.naics_recorded, s.naics), naics = o.naics,
                           industry = coalesce((select b.label from industry_benchmarks b where o.naics like b.naics_prefix || '%'
                                                order by length(b.naics_prefix) desc limit 1), s.industry)
                    from naics_overrides o where o.biz_key = s.biz_key and s.naics is distinct from o.naics""")
                if cur.rowcount:
                    print(f"NAICS corrections applied to {cur.rowcount:,} other listings", flush=True)
        except psycopg.Error as e:
            print(f"NAICS corrections skipped (non-fatal): {e}", flush=True)
        # Calibrate the raw estimates: the admin's industry figures, else corrections learned from real ones.
        try:
            with conn.transaction():
                # Corrections are learned from Oklahoma's reported revenues (Form 990, SEC), where the
                # public-records steps run; other states use them as they are and never overwrite them.
                if state == "OK":
                    calibration.learn(cur, state, calibration.Calibration(cur).growth_factor)
                cal = calibration.Calibration(cur)
                cal.apply_simple(cur)
                cal.apply_growth(cur)
                cal.apply_stage(cur)
        except psycopg.Error as e:
            print(f"Calibration failed (non-fatal): {e}", flush=True)
        # A pin outside the state is an out-of-state mailing or head-office address on a filing (e.g. a
        # PPP loan listing the owner's Ohio address): keep the business in the list, off the map.
        south, north, west, east = states.bbox(state)
        cur.execute("update stage_biz set lat = null, lon = null where lat is not null and not "
                    "(lat::float8 between %s and %s and lon::float8 between %s and %s)", (south, north, west, east))
        print(f"Pins outside {states.name(state)} taken off the map: {cur.rowcount:,}", flush=True)
        cur.execute("select count(*) from stage_biz where geo_precision = 'zip'")
        print(f"listed at an approximate (ZIP) location: {cur.fetchone()[0]:,}")
        # Safety net: a truncated input file must never wipe the site. Refuse to shrink a state's
        # listings by more than 30% unless LOAD_ALLOW_SHRINK=1.
        cur.execute("select count(*) from stage_biz")
        staged = cur.fetchone()[0]
        cur.execute("select count(*) from businesses where state = %s", (state,))
        existing = cur.fetchone()[0]
        if existing and staged < 0.7 * existing and os.environ.get("LOAD_ALLOW_SHRINK") != "1":
            raise SystemExit(f"Refusing to load: {staged:,} businesses would replace {existing:,} "
                             f"(more than a 30% drop). Set LOAD_ALLOW_SHRINK=1 if that's intended.")
        casts = {
            "is_individual": "coalesce(is_individual::boolean, false)",
            "is_nonprofit": "coalesce(is_nonprofit::boolean, false)",
            "jobs_reported": "jobs_reported::numeric::int",
            "chain_locations": "chain_locations::numeric::int",
            "lat": "lat::float8", "lon": "lon::float8",
        }
        numeric = {c for c in BIZ_COLS if c.startswith(("est_", "total_"))} - {"est_method", "est_confidence"}
        select = ", ".join(casts.get(c) or (f"{c}::numeric" if c in numeric else c) for c in BIZ_COLS)
        cols = [c for c in BIZ_COLS if c != "biz_key"]
        updates = ", ".join(f"{c} = excluded.{c}" for c in cols)
        # Only rewrite rows that changed: rewriting all of them every day bloats the table and
        # leaves the database busy vacuuming, which made the site hang for minutes after a load.
        changed = (f"({', '.join('businesses.' + c for c in cols)}) is distinct from "
                   f"({', '.join('excluded.' + c for c in cols)})")
        cur.execute(f"insert into businesses ({', '.join(BIZ_COLS)}) "
                    f"select distinct on (biz_key) {select} from stage_biz "
                    f"on conflict (biz_key) do update set {updates} where {changed}")
        print(f"businesses added or changed: {cur.rowcount:,}")
        cur.execute("delete from businesses b where state = %s "
                    "and not exists (select 1 from stage_biz s where s.biz_key = b.biz_key)", (state,))
        print(f"businesses removed: {cur.rowcount:,}")

        cur.execute(f"create temp table stage_loans ({', '.join(c + ' text' for c in LOAN_COLS)})")
        with cur.copy(f"copy stage_loans ({', '.join(LOAN_COLS)}) from stdin") as cp:
            for r in rows(os.path.join(DATA_DIR, "loans.csv"), LOAN_COLS):
                cp.write_row(r)
        cur.execute("""
            insert into ppp_loans (loan_number, business_id, draw, date_approved, amount,
                payroll_proceed, forgiveness_amount, loan_status, lender, jobs_reported)
            select distinct on (s.loan_number) s.loan_number, b.id, s.draw, s.date_approved::date,
                s.amount::numeric, s.payroll_proceed::numeric, s.forgiveness_amount::numeric,
                s.loan_status, s.lender, s.jobs_reported::numeric::int
            from stage_loans s join businesses b on b.biz_key = s.biz_key
            on conflict (loan_number) do update set business_id = excluded.business_id,
                draw = excluded.draw, date_approved = excluded.date_approved, amount = excluded.amount,
                payroll_proceed = excluded.payroll_proceed, forgiveness_amount = excluded.forgiveness_amount,
                loan_status = excluded.loan_status, lender = excluded.lender,
                jobs_reported = excluded.jobs_reported
            where (ppp_loans.business_id, ppp_loans.draw, ppp_loans.date_approved, ppp_loans.amount,
                   ppp_loans.payroll_proceed, ppp_loans.forgiveness_amount, ppp_loans.loan_status,
                   ppp_loans.lender, ppp_loans.jobs_reported)
              is distinct from (excluded.business_id, excluded.draw, excluded.date_approved, excluded.amount,
                   excluded.payroll_proceed, excluded.forgiveness_amount, excluded.loan_status,
                   excluded.lender, excluded.jobs_reported)""")
        print(f"ppp_loans added or changed: {cur.rowcount:,}")
        # Fresh statistics before the steps below join on the new rows: for a state loaded for the first time the
        # planner otherwise thinks it has no businesses and picks nested loops (Colorado's bank links ran 45 min
        # into the statement timeout). ANALYZE counts this transaction's own inserts.
        cur.execute("analyze businesses; analyze ppp_loans;")
        # Newer Form 5500 headcounts override the PPP-era estimate; a failure here must not undo the load.
        try:
            with conn.transaction():
                headcount_estimates.apply(cur, state.upper())
        except psycopg.Error as e:
            print(f"Re-basing on retirement-plan headcounts failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                headcount_estimates.apply_fleet(cur, state.upper())
        except psycopg.Error as e:
            print(f"Re-basing trucking companies on their fleets failed (non-fatal): {e}", flush=True)
        # Counties from where each pin sits, where no record gave one (the location filter's county choice).
        try:
            import counties
            with conn.transaction():
                counties.fill(cur, state.upper())
        except Exception as e:   # a download or boundary-file problem must not stop the load
            print(f"Filling counties failed (non-fatal): {e}", flush=True)
        # Reported figures (SEC, bank call reports, Form 990) beat any estimate.
        try:
            with conn.transaction():
                enrich.apply_reported(cur, state.upper())
        except psycopg.Error as e:
            print(f"Applying reported financials failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                enrich.apply_known(cur, state.upper())
        except psycopg.Error as e:
            print(f"Applying verified figures failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                enrich.apply_public_listed(cur, state.upper())
        except psycopg.Error as e:
            print(f"Marking listed companies failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                enrich.apply_found_websites(cur, state.upper())
        except psycopg.Error as e:
            print(f"Applying found websites failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                enrich.apply_owners(cur, state.upper())
        except psycopg.Error as e:
            print(f"Filling owners failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                enrich.apply_lenders(cur, state.upper())
        except psycopg.Error as e:
            print(f"Lender links failed (non-fatal): {e}", flush=True)
        try:
            with conn.transaction():
                enrich.apply_signals(cur, state.upper())
        except psycopg.Error as e:
            print(f"Sell signals failed (non-fatal): {e}", flush=True)
        cur.execute("analyze businesses; analyze ppp_loans;")
    # After the load commits: vacuum refreshes the visibility map, so map-area counts can be answered from
    # businesses_geo_cover_idx alone instead of reading every row (7s -> well under 1s for Oklahoma City).
    try:
        with psycopg.connect(database_url(), autocommit=True) as vac:
            vac.execute("vacuum (analyze) businesses")
    except psycopg.Error as e:
        print(f"Vacuum after load failed (non-fatal): {e}", flush=True)
    try:
        with psycopg.connect(database_url()) as conn:
            map_tables.refresh(conn, state.upper())
    except psycopg.Error as e:
        print(f"Map tables failed (non-fatal): {e}", flush=True)
    try:
        with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
            if state == "OK":   # the admin industries page describes Oklahoma's figures
                industry_reference.refresh(cur, state.upper())
    except psycopg.Error as e:
        print(f"Industry reference failed (non-fatal): {e}", flush=True)
    # Stamp the load, then ask the site to refresh its cached pages (it does only when there's a newer
    # stamp than its last refresh: /api/revalidate). Otherwise business pages kept old figures for a day.
    try:
        with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
            cur.execute("insert into etl_state (key, value, updated_at) values ('last_load', to_jsonb(now()), now()) "
                        "on conflict (key) do update set value = excluded.value, updated_at = now()")
    except psycopg.Error as e:
        print(f"Load stamp failed (non-fatal): {e}", flush=True)
    site = os.environ.get("SITE_URL", "https://www.seebitda.com").rstrip("/")
    try:
        with urllib.request.urlopen(f"{site}/api/revalidate", timeout=60) as r:
            print(f"Site pages refreshed: {r.read()[:200].decode('utf-8', 'replace')}", flush=True)
    except Exception as e:  # noqa: BLE001
        print(f"Site page refresh failed (non-fatal): {e!r}", flush=True)
    # Then tell Bing which pages changed (etl/indexnow.py), for ChatGPT search and Copilot.
    try:
        import indexnow
        indexnow.main()
    except Exception as e:  # noqa: BLE001
        print(f"IndexNow failed (non-fatal): {e!r}", flush=True)


if __name__ == "__main__":
    main()
