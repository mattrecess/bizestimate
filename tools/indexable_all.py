"""One-off: apply the schema (adds businesses.indexable) and mark every state. Re-runnable: only changed rows are written."""
import os
import subprocess  # FROM=MI resumes at that state
import sys

etl = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl")
subprocess.run([sys.executable, os.path.join(etl, "migrate.py")], check=True)
subprocess.run([sys.executable, os.path.join(etl, "indexable.py"), "--state", "ALL", "--from", os.environ.get("FROM", "")],
               check=True)
