# If the site is down

## 1. Roll back without rebuilding (fastest)
Vercel → project **bizestimate** → **Deployments** → the last deployment that worked → **⋯** → **Instant Rollback**.
This switches traffic back in seconds and doesn't rebuild, so it works even when the database is struggling.
Since Dec 31 the site also builds without the database, so a normal redeploy works during an outage too.

## 2. Stuck database connections (Dec 29 and Dec 31 outages)
Symptom: pages hang, then return 500s; the database is idle but website connections (application "Supavisor")
sit "active" waiting on the client (wait event ClientRead) or "idle in transaction" for minutes.

Automatic since Dec 31: the **site-watchdog** job (pg_cron, every minute, `db/watchdog.sql`) ends website
connections stuck over 2 minutes and records counts in `conn_watch` (7 days). Check it:
`db-probe` workflow with script `watchdog_status`.

## 3. Where to look for the trigger
- Vercel → **Logs**, filtered to the outage window: timeouts (504) and errors (500).
- `conn_watch`: when stuck connections started and how many the watchdog ended.
