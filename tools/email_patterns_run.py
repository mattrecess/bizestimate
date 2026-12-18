"""Run the nightly email-format step once (etl/email_patterns.py). Counts only in the log.
Run via the DB probe workflow (script: email_patterns_run)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "etl"))
sys.argv = ["email_patterns.py", "--state", "OK"]
import email_patterns  # noqa: E402

email_patterns.main()
