"""Fill in each business's county from where its pin sits, where no record gave one (Overture-only listings, most
of Oklahoma's). Uses the Census Bureau's county boundaries (cartographic boundary file, free), read with a small
shapefile reader so no extra packages are needed. Never overwrites a county a record gave.

    python etl/counties.py --state OK
"""
import argparse
import io
import os
import struct
import zipfile

import psycopg

import states
from load import database_url
from netutil import urlopen

URL = "https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_500k.zip"
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
CACHE = os.path.join(DATA_DIR, "cb_2023_us_county_500k.zip")


def _dbf(raw):
    """Rows of a dBase file as dicts of stripped strings."""
    n, header_len, rec_len = struct.unpack("<xxxxIHH", raw[:12])
    fields, pos = [], 32
    while raw[pos] != 0x0D:
        name = raw[pos:pos + 11].split(b"\0")[0].decode()
        fields.append((name, raw[pos + 16]))
        pos += 32
    rows = []
    for i in range(n):
        rec, off, row = raw[header_len + i * rec_len:header_len + (i + 1) * rec_len], 1, {}
        for name, size in fields:
            row[name] = rec[off:off + size].decode("latin-1").strip()
            off += size
        rows.append(row)
    return rows


def _polygons(raw):
    """Each shape's rings ([(lon, lat), ...]) and bounding box, in file order."""
    out, pos = [], 100
    while pos < len(raw):
        _, length = struct.unpack(">ii", raw[pos:pos + 8])
        body = raw[pos + 8:pos + 8 + length * 2]
        pos += 8 + length * 2
        if struct.unpack("<i", body[:4])[0] != 5:
            out.append(([], (0, 0, 0, 0)))
            continue
        box = struct.unpack("<4d", body[4:36])
        nparts, npoints = struct.unpack("<2i", body[36:44])
        parts = list(struct.unpack(f"<{nparts}i", body[44:44 + 4 * nparts])) + [npoints]
        pts = struct.unpack(f"<{2 * npoints}d", body[44 + 4 * nparts:44 + 4 * nparts + 16 * npoints])
        rings = [[(pts[2 * j], pts[2 * j + 1]) for j in range(parts[k], parts[k + 1])] for k in range(nparts)]
        out.append((rings, box))
    return out


def load_counties(fips):
    """[(name, bbox, rings)] for one state's counties."""
    if not os.path.exists(CACHE):
        os.makedirs(DATA_DIR, exist_ok=True)
        with urlopen(URL, timeout=300) as r, open(CACHE, "wb") as f:
            f.write(r.read())
    with zipfile.ZipFile(CACHE) as z:
        names = z.namelist()
        dbf = _dbf(z.read(next(n for n in names if n.endswith(".dbf"))))
        shp = _polygons(z.read(next(n for n in names if n.endswith(".shp"))))
    return [(row["NAME"], box, rings) for row, (rings, box) in zip(dbf, shp) if row["STATEFP"] == fips and rings]


def inside(lon, lat, rings):
    """Even-odd ray casting over every ring (holes and islands included)."""
    hit = False
    for ring in rings:
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                hit = not hit
            j = i
    return hit


def county_of(lon, lat, counties):
    for name, (w, s, e, n), rings in counties:
        if w <= lon <= e and s <= lat <= n and inside(lon, lat, rings):
            return name
    return None


def fill(cur, state):
    counties = load_counties(states.FIPS[state])
    cur.execute("""select biz_key, lat, lon from businesses
                   where state = %s and coalesce(county, '') = '' and lat is not null""", (state,))
    rows, seen, out = cur.fetchall(), {}, []
    for key, lat, lon in rows:
        spot = (round(float(lon), 4), round(float(lat), 4))   # ~10 m: neighbours share one lookup
        if spot not in seen:
            seen[spot] = county_of(spot[0], spot[1], counties)
        if seen[spot]:
            out.append((seen[spot], key))
    cur.execute("create temp table county_fill (county text, biz_key text) on commit drop")
    with cur.copy("copy county_fill (county, biz_key) from stdin") as cp:
        for r in out:
            cp.write_row(r)
    cur.execute("""update businesses b set county = f.county from county_fill f
                   where b.biz_key = f.biz_key and coalesce(b.county, '') = ''""")
    print(f"Counties filled from map pins: {cur.rowcount:,} of {len(rows):,} without one "
          f"({len(counties)} counties in the boundary file)", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    state = ap.parse_args().state.upper()
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        fill(cur, state)


if __name__ == "__main__":
    main()
