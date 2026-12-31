"""Runs etl/fl_property.py (all 67 Florida counties)."""
import os, sys
os.environ["DATABASE_URL"] = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
sys.path.insert(0, "etl")
import fl_property
fl_property.main()
