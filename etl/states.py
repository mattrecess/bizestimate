"""States: names, rough bounding boxes, and which states are launched.

A state is "launched" once its pilot checks pass (size, speed, accuracy). Until then its businesses are in
the database but kept out of search engines and the site's browsing: not in the sitemaps, not sent to
IndexNow, not on the map, list or search, and their pages carry noindex. The list is
web/lib/launched-states.json (default: Oklahoma only), read by the site as well.
"""
import json
import os

# (name, south, north, west, east), padded about 0.1 degree so border towns aren't cut off.
_STATES = {
    "AL": ("Alabama", 30.1, 35.1, -88.6, -84.8), "AK": ("Alaska", 51.0, 71.5, -180.0, -129.9),
    "AZ": ("Arizona", 31.2, 37.1, -115.0, -108.9), "AR": ("Arkansas", 32.9, 36.6, -94.7, -89.5),
    "CA": ("California", 32.4, 42.1, -124.6, -114.0), "CO": ("Colorado", 36.9, 41.1, -109.2, -101.9),
    "CT": ("Connecticut", 40.9, 42.1, -73.8, -71.7), "DE": ("Delaware", 38.4, 39.9, -75.9, -74.9),
    "DC": ("District of Columbia", 38.7, 39.1, -77.2, -76.8), "FL": ("Florida", 24.3, 31.1, -87.7, -79.9),
    "GA": ("Georgia", 30.3, 35.1, -85.7, -80.7), "HI": ("Hawaii", 18.8, 22.4, -160.4, -154.7),
    "ID": ("Idaho", 41.9, 49.1, -117.3, -110.9), "IL": ("Illinois", 36.9, 42.6, -91.6, -87.4),
    "IN": ("Indiana", 37.7, 41.8, -88.2, -84.7), "IA": ("Iowa", 40.3, 43.6, -96.7, -90.1),
    "KS": ("Kansas", 36.9, 40.1, -102.2, -94.5), "KY": ("Kentucky", 36.4, 39.2, -89.7, -81.9),
    "LA": ("Louisiana", 28.8, 33.1, -94.1, -88.7), "ME": ("Maine", 42.9, 47.5, -71.2, -66.8),
    "MD": ("Maryland", 37.8, 39.8, -79.6, -75.0), "MA": ("Massachusetts", 41.1, 42.9, -73.6, -69.8),
    "MI": ("Michigan", 41.6, 48.4, -90.5, -82.3), "MN": ("Minnesota", 43.4, 49.5, -97.3, -89.4),
    "MS": ("Mississippi", 30.1, 35.1, -91.8, -88.0), "MO": ("Missouri", 35.9, 40.7, -95.9, -89.0),
    "MT": ("Montana", 44.3, 49.1, -116.1, -103.9), "NE": ("Nebraska", 39.9, 43.1, -104.1, -95.2),
    "NV": ("Nevada", 35.0, 42.1, -120.1, -113.9), "NH": ("New Hampshire", 42.6, 45.4, -72.6, -70.5),
    "NJ": ("New Jersey", 38.8, 41.4, -75.7, -73.8), "NM": ("New Mexico", 31.2, 37.1, -109.1, -102.9),
    "NY": ("New York", 40.4, 45.1, -79.8, -71.8), "NC": ("North Carolina", 33.7, 36.7, -84.4, -75.4),
    "ND": ("North Dakota", 45.8, 49.1, -104.1, -96.5), "OH": ("Ohio", 38.3, 42.0, -84.9, -80.4),
    "OK": ("Oklahoma", 33.6, 37.1, -103.1, -94.4), "OR": ("Oregon", 41.9, 46.4, -124.7, -116.4),
    "PA": ("Pennsylvania", 39.6, 42.4, -80.6, -74.6), "RI": ("Rhode Island", 41.1, 42.1, -71.9, -71.1),
    "SC": ("South Carolina", 32.0, 35.3, -83.4, -78.5), "SD": ("South Dakota", 42.4, 46.0, -104.1, -96.4),
    "TN": ("Tennessee", 34.9, 36.7, -90.4, -81.6), "TX": ("Texas", 25.8, 36.6, -106.7, -93.5),
    "UT": ("Utah", 36.9, 42.1, -114.1, -108.9), "VT": ("Vermont", 42.7, 45.1, -73.5, -71.4),
    "VA": ("Virginia", 36.5, 39.5, -83.7, -75.2), "WA": ("Washington", 45.5, 49.1, -124.8, -116.9),
    "WV": ("West Virginia", 37.1, 40.7, -82.7, -77.7), "WI": ("Wisconsin", 42.4, 47.2, -92.9, -86.2),
    "WY": ("Wyoming", 40.9, 45.1, -111.1, -104.0),
}

# Census state FIPS codes, for the County Business Patterns and Economic Census APIs.
FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11",
    "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21",
    "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30",
    "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39",
    "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49",
    "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56",
}


def current():
    """The state this pipeline run is for: ETL_STATE, which etl/run.sh and the pilot workflow set. Modules that
    load state-specific figures (job growth) use it when the caller doesn't pass a state."""
    return (os.environ.get("ETL_STATE") or "OK").upper()


def name(code):
    return _STATES.get(code.upper(), (code.upper(),))[0]


def bbox(code):
    """(south, north, west, east) for the state; the whole country for an unknown code."""
    s = _STATES.get(code.upper())
    return s[1:] if s else (18.0, 72.0, -180.0, -66.0)


LAUNCHED_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", "lib", "launched-states.json")


def launched(cur=None):
    """State codes shown on the map and sent to search engines: web/lib/launched-states.json, which the
    site reads too (one list for both). Oklahoma if the file is missing or empty."""
    try:
        with open(LAUNCHED_FILE) as f:
            codes = [c.upper() for c in json.load(f) if isinstance(c, str) and c.upper() in _STATES]
        return codes or ["OK"]
    except (OSError, ValueError):
        return ["OK"]
