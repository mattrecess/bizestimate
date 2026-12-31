"""Runs etl/twins.py (same-name pages: distinct titles, duplicates point at their twin)."""
import os, sys
os.environ["DATABASE_URL"] = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
sys.path.insert(0, "etl")
import twins
twins.main()
