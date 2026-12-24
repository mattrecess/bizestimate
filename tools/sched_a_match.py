"""Why Schedule A matched no employers: our Form 5500 EINs for one state vs the 2024 Schedule A file.
Counts and EIN formats (length, digits only?) only; no EINs or names printed."""
import os, re, sys
from collections import Counter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
import form5500  # noqa: E402
from load import database_url  # noqa: E402
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("""select distinct h.ein from headcounts h join businesses b on b.biz_key = h.biz_key
                   where b.state = 'KY' and h.source = 'form5500' and h.ein is not null""")
    ours = [r[0] for r in cur.fetchall()]
fmt = lambda e: f"len{len(e)}{'' if e.isdigit() else '-nondigit'}"  # noqa: E731
print("our EINs:", len(ours), Counter(fmt(e) for e in ours).most_common(4))
norm = {re.sub(r"\D", "", e) for e in ours}
if os.environ.get("SKIP_RAW") != "1":
  header, reader = form5500._zip_rows(form5500.SCH_A.format(year=2024, form="F_SCH_A"))
  i = header.index("SCH_A_EIN")
  seen, hits, formats = 0, 0, Counter()
  for row in reader:
      seen += 1
      e = row[i].strip()
      formats[fmt(e)] += 1
      if re.sub(r"\D", "", e) in norm:
          hits += 1
  print("Schedule A rows", seen, "formats", formats.most_common(4), "rows matching our KY EINs", hits)
form5500.INSURANCE_YEARS = 2
import tempfile  # noqa: E402
form5500.CACHE_DIR = tempfile.mkdtemp()
ins, brk = form5500.load_insurance("KY", norm)
print("load_insurance: employers with contracts", len(ins), "with brokers", len(brk))
