"""Public companies: every company with a US stock ticker, from the SEC's ticker list, for the Top 100 and
likely-sellers lists to leave out (they list private companies only). State-independent; refreshed daily.

    DATABASE_URL=... SEC_USER_AGENT="BizEstimate you@example.com" python etl/public_companies.py

Stored as public_companies(key, name, ticker): key is the first two significant words of the name, the same
key web/lib/top100.ts makes from a business name ("SPIRIT AEROSYSTEMS HOLDINGS" and "Spirit Aerosystems
Incorporated" both give "SPIRIT AEROSYSTEMS").
"""
import json
import os
import re

import psycopg

from load import database_url
from netutil import urlopen

URL = "https://www.sec.gov/files/company_tickers.json"
SKIP = {"THE", "INC", "LLC", "CO", "CORP", "CORPORATION", "USA", "COMPANY", "INCORPORATED", "LTD", "PLC", "HOLDINGS",
        "HOLDING", "GROUP", "LP", "SA", "NV", "AG", "SE"}


def key(name):
    words = [w for w in re.sub(r"[^A-Z0-9 ]", " ", name.upper()).split() if len(w) > 1 and w not in SKIP]
    # One distinctive word is enough on its own ("MATCH GROUP" -> "MATCH", "BUCKLE INC" -> "BUCKLE").
    return " ".join(words[:2]) if len(words) >= 2 else (words[0] if words and len(words[0]) >= 4 else None)


def main():
    ua = os.environ.get("SEC_USER_AGENT", "").strip()
    if not ua:
        print("public_companies: skipped; needs SEC_USER_AGENT", flush=True)
        return
    with urlopen(URL, headers={"User-Agent": ua, "Accept-Encoding": "identity"}, timeout=60) as r:
        rows = json.loads(r.read()).values()
    keep = {}
    for row in rows:
        k = key(row.get("title") or "")
        if k and k not in keep:
            keep[k] = (row["title"], row.get("ticker"))
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("create table if not exists public_companies (key text primary key, name text, ticker text)")
        cur.execute("truncate public_companies")
        with cur.copy("copy public_companies (key, name, ticker) from stdin") as cp:
            for k, (n, t) in keep.items():
                cp.write_row((k, n, t))
    print(f"public_companies: {len(keep):,} public companies (from {len(rows):,} tickers)", flush=True)


if __name__ == "__main__":
    main()
