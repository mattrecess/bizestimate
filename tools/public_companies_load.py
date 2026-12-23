"""Load the public-company list now (etl/public_companies.py), instead of waiting for the nightly records run."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import public_companies  # noqa: E402

public_companies.main()
