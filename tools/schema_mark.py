"""Record db/schema.sql as applied (its hash in etl_state), so loads skip the schema step until the file changes.
Use only when the current file is known to be applied (a load since its last change ran the schema step)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import ROOT, database_url, schema_done, schema_unchanged  # noqa: E402

schema = open(os.path.join(ROOT, "db", "schema.sql")).read()
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    print("already marked:", schema_unchanged(cur, schema))
    schema_done(cur, schema)
    print("marked:", schema_unchanged(cur, schema))
