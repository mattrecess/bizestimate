"""Form 5500 Schedule A layout: column names and row counts of the main file and the broker file (Part 1).
No company or person names are printed."""
import csv, io, tempfile, zipfile
from urllib.request import urlopen

for form in ("F_SCH_A", "F_SCH_A_PART1"):
    url = f"https://askebsa.dol.gov/FOIA%20Files/2023/Latest/{form}_2023_Latest.zip"
    with tempfile.TemporaryFile() as tmp:
        with urlopen(url, timeout=900) as r:
            while chunk := r.read(1 << 20):
                tmp.write(chunk)
        print(form, f"{tmp.tell() / 1e6:,.0f} MB")
        tmp.seek(0)
        with zipfile.ZipFile(tmp) as z:
            name = next(n for n in z.namelist() if n.lower().endswith(".csv"))
            with z.open(name) as f:
                rd = csv.reader(io.TextIOWrapper(f, encoding="latin-1", newline=""))
                header = next(rd)
                print(" columns:", header)
                filled = [0] * len(header)
                n = 0
                for row in rd:
                    n += 1
                    for i, v in enumerate(row[:len(header)]):
                        if v.strip():
                            filled[i] += 1
                print(" rows:", n)
                print(" filled:", {h: c for h, c in zip(header, filled)})
