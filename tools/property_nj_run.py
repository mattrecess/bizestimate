"""Runs etl/property_states.py for New Jersey only."""
import os, sys
os.environ["DATABASE_URL"] = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
sys.path.insert(0, "etl")
import property_states
property_states.ensure_pyogrio()
property_states.load_state("NJ")
