"""Building-level coordinates from Overture Maps open data (addresses + building footprints).

For each business, in order of preference:
  1. 'rooftop'  - its exact address appears in Overture's address points (county/city address data);
  2. 'place'    - a business with a matching name appears in Overture places near its street location;
  3. 'building' - the address is placed between same-street, same-side (odd/even) neighbours from
                  Overture, or failing that at the Census street point, then moved onto the nearest
                  building footprint.
Everything is read straight from Overture's public S3 bucket, filtered to the state's bounding box,
and cached under data/ per release.
"""
import math
import os
import re
from collections import defaultdict

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import pyarrow.parquet as pq

import states
from matching import name_score, name_tokens, normalize_street, parse_address, street_core

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, "..", "data")
BUCKET = "overturemaps-us-west-2"


def bounds(state):
    """(west, south, east, north) for the state, from states.py (every state, not only Oklahoma: other
    states failed here with KeyError and kept street-level pins)."""
    if (state or "").upper() not in states._STATES:
        raise ValueError(f"unknown state {state!r}: refusing to download Overture for the whole country")
    south, north, west, east = states.bbox(state)
    return west, south, east, north

SNAP_METERS = 80          # max distance from a street point to a building edge (parking lots)
NEIGHBOUR_SPAN = 200      # max house-number gap to interpolate between neighbours
MIN_BUILDING_M2 = 60      # ignore sheds and carports
PLACE_RADIUS_M = 1_500    # how far from the street point a same-name place may be
PLACE_MIN_SCORE = 0.6     # name similarity (0-1) needed for a place match
ZIP_SEARCH_M = 25_000     # when only the ZIP is known: search this far, but only same-ZIP, near-exact names


def _fs():
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    kw = {"anonymous": True, "region": "us-west-2"}
    if proxy:
        kw["proxy_options"] = proxy
    return pafs.S3FileSystem(**kw)


def latest_release(fs):
    infos = fs.get_file_info(pafs.FileSelector(f"{BUCKET}/release/"))
    return sorted(i.base_name for i in infos if i.type == pafs.FileType.Directory)[-1]


def _fetch(fs, release, theme, kind, columns, bounds, path, extra_filter=None):
    """Stream one layer's rows inside the state's box to a parquet file, batch by batch: a big state's buildings
    (tens of millions) held in memory at once crashed the runner (Texas). Written to a temporary name first, so an
    interrupted download is never mistaken for a finished one."""
    west, south, east, north = bounds
    x, y = pc.field("bbox", "xmin"), pc.field("bbox", "ymin")
    flt = (x >= west) & (x <= east) & (y >= south) & (y <= north)
    if extra_filter is not None:
        flt = flt & extra_filter
    dataset = ds.dataset(f"{BUCKET}/release/{release}/theme={theme}/type={kind}/", filesystem=fs, format="parquet")
    scanner = dataset.scanner(columns=columns, filter=flt, batch_size=200_000, batch_readahead=2, fragment_readahead=2)
    tmp, writer, rows = path + ".part", None, 0
    for batch in scanner.to_batches():
        if batch.num_rows:
            writer = writer or pq.ParquetWriter(tmp, batch.schema)
            writer.write_batch(batch)
            rows += batch.num_rows
    if writer is None:
        pq.write_table(scanner.projected_schema.empty_table(), tmp)
    else:
        writer.close()
    os.replace(tmp, path)
    print(f"  {rows:,} rows", flush=True)


def load_layers(state):
    """Return (release, addresses, buildings, places tables), downloading once per release."""
    fs = _fs()
    release = os.environ.get("OVERTURE_RELEASE") or latest_release(fs)
    box = bounds(state)
    os.makedirs(DATA_DIR, exist_ok=True)
    addr_path = os.path.join(DATA_DIR, f"overture_{state.lower()}_addresses_{release}.parquet")
    bld_path = os.path.join(DATA_DIR, f"overture_{state.lower()}_buildings_{release}.parquet")
    if not os.path.exists(addr_path):
        print(f"Overture {release}: downloading {state} address points…", flush=True)
        _fetch(fs, release, "addresses", "address", {
            "number": pc.field("number"), "street": pc.field("street"), "postcode": pc.field("postcode"),
            "lon": pc.field("bbox", "xmin"), "lat": pc.field("bbox", "ymin"),
        }, box, addr_path, pc.field("country") == "US")
    if not os.path.exists(bld_path):
        print(f"Overture {release}: downloading {state} building footprints…", flush=True)
        _fetch(fs, release, "buildings", "building", {
            "xmin": pc.field("bbox", "xmin"), "xmax": pc.field("bbox", "xmax"),
            "ymin": pc.field("bbox", "ymin"), "ymax": pc.field("bbox", "ymax"),
        }, box, bld_path)
    places_path = os.path.join(DATA_DIR, f"overture_{state.lower()}_places_v5_{release}.parquet")
    if not os.path.exists(places_path):
        print(f"Overture {release}: downloading {state} places…", flush=True)
        t = _fetch(fs, release, "places", "place", {
            "name": pc.field("names", "primary"), "confidence": pc.field("confidence"),
            "websites": pc.field("websites"), "phones": pc.field("phones"),
            "postcode": pc.struct_field(pc.list_element(pc.field("addresses"), 0), "postcode"),
            # used by places_only.py to list businesses that aren't in the loan data
            "id": pc.field("id"),
            "category": pc.field("basic_category"),
            "category_detail": pc.struct_field(pc.field("taxonomy"), "primary"),
            "status": pc.field("operating_status"),
            "street": pc.struct_field(pc.list_element(pc.field("addresses"), 0), "freeform"),
            "locality": pc.struct_field(pc.list_element(pc.field("addresses"), 0), "locality"),
            "region": pc.struct_field(pc.list_element(pc.field("addresses"), 0), "region"),
            "lon": pc.field("bbox", "xmin"), "lat": pc.field("bbox", "ymin"),
        }, box, places_path)
    # Buildings stay on disk (a ParquetFile, read in batches by BuildingIndex); the other layers are small enough.
    return release, pq.ParquetFile(addr_path), pq.ParquetFile(bld_path), pq.ParquetFile(places_path)


def _meters(lat):
    return 111_320 * math.cos(math.radians(lat)), 110_540   # metres per degree lon, lat


class BuildingIndex:
    CELL = 0.001  # degrees, ~100 m

    def __init__(self, table, near=None):
        """near: cells (as from cell_of) to keep buildings for; None keeps all. A big state has tens of millions
        of footprints, far more than fit in memory as Python objects, and only those near a business matter."""
        self.cells = defaultdict(list)
        kept = 0
        # A ParquetFile is read a batch at a time (a big state's footprints don't fit in memory as Python floats).
        batches = table.iter_batches(batch_size=500_000, columns=["xmin", "xmax", "ymin", "ymax"]) \
            if isinstance(table, pq.ParquetFile) else table.to_batches(max_chunksize=500_000)
        for x0, x1, y0, y1 in (row for b in batches
                               for row in zip(*(b.column(c).to_pylist() for c in ("xmin", "xmax", "ymin", "ymax")))):
            if near is not None and not any((cx, cy) in near
                                            for cx in range(int(x0 // self.CELL), int(x1 // self.CELL) + 1)
                                            for cy in range(int(y0 // self.CELL), int(y1 // self.CELL) + 1)):
                continue
            mx, my = _meters(y0)
            if (x1 - x0) * mx * (y1 - y0) * my < MIN_BUILDING_M2:
                continue
            rect = (x0, x1, y0, y1)
            for cx in range(int(x0 // self.CELL), int(x1 // self.CELL) + 1):
                for cy in range(int(y0 // self.CELL), int(y1 // self.CELL) + 1):
                    self.cells[(cx, cy)].append(rect)
            kept += 1
        print(f"Indexed {kept:,} building footprints", flush=True)

    def snap(self, lat, lon, max_m=SNAP_METERS):
        """Centre of the building whose outline is nearest (within max_m), or None."""
        mx, my = _meters(lat)
        reach = int(math.ceil(max_m / 111_000 / self.CELL)) + 1
        cx, cy = int(lon // self.CELL), int(lat // self.CELL)
        best, best_d = None, max_m
        for i in range(cx - reach, cx + reach + 1):
            for j in range(cy - reach, cy + reach + 1):
                for x0, x1, y0, y1 in self.cells.get((i, j), ()):
                    dx = max(x0 - lon, 0, lon - x1) * mx
                    dy = max(y0 - lat, 0, lat - y1) * my
                    d = math.hypot(dx, dy)
                    if d < best_d or (d == best_d == 0 and best is not None and
                                      (x1 - x0) * (y1 - y0) < (best[1] - best[0]) * (best[3] - best[2])):
                        best, best_d = (x0, x1, y0, y1), d
        if best is None:
            return None
        return (best[2] + best[3]) / 2, (best[0] + best[1]) / 2


def _batches(table, columns, size=500_000):
    """Rows of a table or parquet file a batch at a time, as tuples of the columns (a big state's layers don't fit
    in memory as Python objects all at once)."""
    it = table.iter_batches(batch_size=size, columns=columns) if isinstance(table, pq.ParquetFile) \
        else table.select(columns).to_batches(max_chunksize=size)
    for b in it:
        yield from zip(*(b.column(c).to_pylist() for c in columns))


class AddressIndex:
    def __init__(self, table, wanted=None):
        """wanted: (core street, zip) keys to keep; None keeps all. Texas has ~15 million address points; only
        those on a business's street are ever looked up."""
        self.exact = {}
        self.loose = defaultdict(list)
        self.by_street = defaultdict(list)   # (core street, zip) -> [(number, lat, lon)]
        for number, street, postcode, lat, lon in _batches(table, ["number", "street", "postcode", "lat", "lon"]):
            if not number or not street or lat is None:
                continue
            m = re.match(r"^\d+", number.strip())
            if not m:
                continue
            n, st, z = m.group(), normalize_street(street), (postcode or "")[:5]
            if wanted is not None and (street_core(st), z) not in wanted:
                continue
            self.exact.setdefault((n, st, z), (lat, lon))
            self.loose[(n, street_core(st), z)].append((lat, lon))
            self.by_street[(street_core(st), z)].append((int(n), lat, lon))
        print(f"Indexed {len(self.exact):,} Overture address points", flush=True)

    def find(self, number, street, zip5):
        hit = self.exact.get((number, street, zip5))
        if hit:
            return hit
        loose = self.loose.get((number, street_core(street), zip5), [])
        return loose[0] if len(loose) == 1 else None

    def interpolate(self, number, street, zip5):
        """Position from same-street, same-side (odd/even) neighbouring house numbers."""
        n = int(number)
        side = [p for p in self.by_street.get((street_core(street), zip5), ()) if p[0] % 2 == n % 2]
        lower = max((p for p in side if p[0] < n and n - p[0] <= NEIGHBOUR_SPAN), default=None)
        upper = min((p for p in side if p[0] > n and p[0] - n <= NEIGHBOUR_SPAN), default=None)
        if lower and upper:
            f = (n - lower[0]) / (upper[0] - lower[0])
            return lower[1] + f * (upper[1] - lower[1]), lower[2] + f * (upper[2] - lower[2])
        near = lower or upper
        if near and abs(near[0] - n) <= 20:
            return near[1], near[2]
        return None


SOCIAL = ("facebook.com", "instagram.com", "twitter.com", "x.com", "linkedin.com", "yelp.com", "tiktok.com")


def pick_website(urls):
    """The business's own site if listed, else a social profile; None if nothing usable."""
    good = [u.strip() for u in (urls or []) if u and re.match(r"^https?://[^\s/]+\.[^\s]+$", u.strip())]
    own = [u for u in good if not any(d in u.lower() for d in SOCIAL)]
    return (own or good or [None])[0]


def pick_phone(numbers):
    """The first listed number as (405) 555-0123, or None if it isn't a US 10-digit number."""
    for n in numbers or []:
        digits = re.sub(r"\D", "", n or "")
        if len(digits) == 11 and digits[0] == "1":
            digits = digits[1:]
        if len(digits) == 10 and digits[0] not in "01":
            return f"({digits[:3]}) {digits[3:6]}-{digits[6:]}"
    return None


class PlaceIndex:
    CELL = 0.01  # degrees, ~1 km

    def __init__(self, table):
        self.cells = defaultdict(list)
        names = set(table.schema_arrow.names) if isinstance(table, pq.ParquetFile) else set(table.column_names)
        cols = ["name", "confidence", "lat", "lon"] + [c for c in ("websites", "phones", "postcode") if c in names]
        n = 0
        for row in _batches(table, cols, 200_000):
            r = dict(zip(cols, row))
            name, conf, lat, lon = r["name"], r["confidence"], r["lat"], r["lon"]
            if lat is None or (conf or 0) < 0.4:
                continue
            tokens = name_tokens(name)
            if not tokens:
                continue
            site = pick_website(r["websites"]) if r.get("websites") else None
            zip5 = (r.get("postcode") or "")[:5]
            phone = pick_phone(r["phones"]) if r.get("phones") else None
            self.cells[(int(lon // self.CELL), int(lat // self.CELL))].append((tokens, lat, lon, site, zip5, phone))
            n += 1
        print(f"Indexed {n:,} Overture places", flush=True)

    def find(self, name, lat, lon, zip5=None):
        """Best same-name place near (lat, lon) as (lat, lon, website, phone), or None.

        With zip5 (the business's location is only known to ZIP level) the search covers the whole
        ZIP area but only accepts near-exact names on places listed in that same ZIP.
        """
        tokens = name_tokens(name)
        if not tokens:
            return None
        radius = ZIP_SEARCH_M if zip5 else PLACE_RADIUS_M
        mx, my = _meters(lat)
        reach = int(math.ceil(radius / 111_000 / self.CELL))
        cx, cy = int(lon // self.CELL), int(lat // self.CELL)
        best, best_key = None, None
        for i in range(cx - reach, cx + reach + 1):
            for j in range(cy - reach, cy + reach + 1):
                for p_tokens, p_lat, p_lon, p_site, p_zip, p_phone in self.cells.get((i, j), ()):
                    score = name_score(tokens, p_tokens)
                    if score < PLACE_MIN_SCORE:
                        continue
                    if zip5 and (p_zip != zip5 or score < 1 or len(tokens & p_tokens) < 2):
                        continue
                    d = math.hypot((p_lon - lon) * mx, (p_lat - lat) * my)
                    if d > radius:
                        continue
                    key = (score, p_site is not None, p_phone is not None, -d)
                    if best_key is None or key > best_key:
                        best, best_key = (p_lat, p_lon, p_site, p_phone), key
        return best


def place(state, rows):
    """rows: [(biz_key, name, address, zip5, lat, lon, street_level)]
    -> {biz_key: (lat, lon, precision, website, phone)}

    lat/lon is the Census street-level point (street_level=True), or the ZIP centre when the Census
    had no match; the ZIP centre is only used to search for same-name places nearby.
    """
    release, addr_tbl, bld_tbl, places_tbl = load_layers(state)
    wanted = set()
    for _, _, address, zip5, *_ in rows:
        parsed = parse_address(address)
        if parsed:
            wanted.add((street_core(parsed[1]), zip5))
    addresses = AddressIndex(addr_tbl, wanted)
    del addr_tbl
    places = PlaceIndex(places_tbl)
    del places_tbl
    # First pass, without buildings: each business's candidate point(s). Then only the footprints near those
    # points are indexed (Texas has tens of millions), and the second pass snaps to them as before.
    plans = []
    for biz_key, name, address, zip5, s_lat, s_lon, street_level in rows:
        parsed = parse_address(address)
        hit = addresses.find(parsed[0], parsed[1], zip5) if parsed else None
        if hit:
            plans.append((biz_key, "rooftop", hit, None, None))
            continue
        hit = places.find(name, s_lat, s_lon, None if street_level else zip5) if s_lat is not None else None
        if hit:
            plans.append((biz_key, "place", (hit[0], hit[1]), hit[2], hit[3]))
            continue
        guess = addresses.interpolate(parsed[0], parsed[1], zip5) if parsed else None
        street = (s_lat, s_lon) if s_lat is not None and street_level else None
        plans.append((biz_key, "building", guess, street, None))
    reach = int(math.ceil(SNAP_METERS / 111_000 / BuildingIndex.CELL)) + 1
    near = set()
    for _, kind, a, b, _ in plans:
        for pt in (a, b) if kind == "building" else (a,):
            if pt:
                cx, cy = int(pt[1] // BuildingIndex.CELL), int(pt[0] // BuildingIndex.CELL)
                near.update((cx + i, cy + j) for i in range(-reach, reach + 1) for j in range(-reach, reach + 1))
    buildings = BuildingIndex(bld_tbl, near)
    del bld_tbl
    out, counts = {}, defaultdict(int)
    for biz_key, kind, a, b, c in plans:
        if kind == "rooftop":
            snapped = buildings.snap(*a, max_m=15) or a
            out[biz_key] = (snapped[0], snapped[1], "rooftop", None, None)
            counts["exact address point"] += 1
        elif kind == "place":
            snapped = buildings.snap(a[0], a[1], max_m=20) or a
            out[biz_key] = (snapped[0], snapped[1], "place", b, c)
            counts["business name match"] += 1
        else:
            snapped = buildings.snap(*a) if a else None
            if snapped:
                out[biz_key] = (snapped[0], snapped[1], "building", None, None)
                counts["neighbours + building"] += 1
                continue
            snapped = buildings.snap(*b) if b else None
            if snapped:
                out[biz_key] = (snapped[0], snapped[1], "building", None, None)
                counts["street point + building"] += 1
                continue
            counts["no building found"] += 1
    # Website and phone: for businesses not placed via a place match, look for a same-name place near the pin.
    names = {r[0]: r[1] for r in rows}
    for biz_key, (lat, lon, precision, site, phone) in out.items():
        if site is None and precision != "place":
            hit = places.find(names[biz_key], lat, lon)
            if hit and (hit[2] or hit[3]):
                out[biz_key] = (lat, lon, precision, hit[2], hit[3])
    with_site = sum(1 for v in out.values() if v[3])
    with_phone = sum(1 for v in out.values() if v[4])
    print(f"Overture {release} placement: {dict(counts)}; websites found: {with_site:,}; phones: {with_phone:,}", flush=True)
    return out
