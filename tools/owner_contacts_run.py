"""Run the nightly owner-contacts step once (etl/owner_contacts.py), to test it. Counts only in the log.
Run via the DB probe workflow (script: owner_contacts_run)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "etl"))
sys.argv = ["owner_contacts.py", "--state", "OK"]
import owner_contacts  # noqa: E402

owner_contacts.main()
