"""Resume marking businesses.indexable from Maine on (the first run stopped at the 40-minute limit after ME)."""
import os
import subprocess
import sys

etl = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl")
subprocess.run([sys.executable, os.path.join(etl, "indexable.py"), "--state", "ALL", "--from", "ME"], check=True)
