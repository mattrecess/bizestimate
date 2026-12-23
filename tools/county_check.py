"""How many businesses carry a county, per launched state (counts only)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg
from load import database_url
from states import launched
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("""select state, count(*), count(*) filter (where coalesce(county,'') <> ''), count(distinct county),
                   count(*) filter (where coalesce(zip,'') <> '') from businesses where state = any(%s) group by 1 order by 1""", (launched(cur),))
    for r in cur.fetchall(): print("state/total/with county/distinct counties/with zip:", r)
    cur.execute("select county, count(*) from businesses where state='TX' and coalesce(county,'')<>'' group by 1 order by 2 desc limit 8")
    print("TX sample:", cur.fetchall())
    cur.execute("select table_name from information_schema.tables where table_name ilike any(array['%zip%','%county%','%fips%'])")
    print("tables:", cur.fetchall())
