"""Runs etl/property_states.py for Wisconsin and Montana."""
import os, sys
os.environ["DATABASE_URL"] = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
sys.path.insert(0, "etl")
import property_states
property_states.ensure_pyogrio()
for st in ["MT", "WI"]:
    property_states.load_state(st)
