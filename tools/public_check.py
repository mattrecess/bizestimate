"""Why a public company slips into a Top 100: size of public_companies and whether given keys are in it. Counts only."""
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
from public_companies import key  # noqa: E402
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("select count(*), max(updated_at) from public_companies") if False else cur.execute("select count(*) from public_companies")
    print("public_companies rows:", cur.fetchone()[0])
    cur.execute("select column_name from information_schema.columns where table_name = 'public_companies'")
    print("columns:", [r[0] for r in cur.fetchall()])
    for n in ["EXXON MOBIL CORPORATION", "SIEMENS GAMESA RENEWABLE ENERGY INC.", "KNOWBE4, INC.", "TWITTER, INC.", "HYLAND SOFTWARE, INC.", "CREDIT KARMA, INC."]:
        k = key(n)
        cur.execute("select count(*) from public_companies where key = %s", (k,))
        print(n, "->", k, "in table:", cur.fetchone()[0] > 0)
    cur.execute("select key from public_companies where key like 'EXXON%%' or key like 'MOBIL%%' limit 5")
    print("exxon-like keys:", [r[0] for r in cur.fetchall()])
