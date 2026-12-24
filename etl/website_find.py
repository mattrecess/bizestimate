"""Websites for businesses that have none, from a web search, kept only when the site itself confirms it.

    DATABASE_URL=... SERPER_API_KEY=... WEBSITE_FIND_LIMIT=40000 python etl/website_find.py --state KS

For each business without a website (largest first; sole proprietors and branches skipped) one search for its
name, city and state. Directory, social, booking and government pages are skipped. A candidate site is fetched
(home page, then a contact page) and accepted only on evidence found on the site:
  - one of the business's known phone numbers, or
  - its ZIP code together with its street number, or
  - its name (the distinctive words) together with its city, when the search's business panel names the site.
Results (and misses) are cached in etl_state, so a business is searched once. Searches cost $1 per 1,000
(Serper). WEBSITE_FIND_LIMIT caps searches per run (0 = none). Logs counts only (public).
"""
import argparse
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlparse

import psycopg

import enrich
import states
from load import database_url
from netutil import urlopen

CACHE = "website_find_cache"
SEARCH_PRICE = 1 / 1000
WORKERS = int(os.environ.get("WEBSITE_FIND_WORKERS") or 24)
UA = "Mozilla/5.0 (compatible; SeeBITDA-bot/1.0; +https://www.seebitda.com)"
# Pages about many businesses, run by someone else (on top of enrich._PLATFORMS).
DIRECTORIES = {"bizapedia.com", "opencorporates.com", "dnb.com", "zoominfo.com", "buzzfile.com", "chamberofcommerce.com",
               "superpages.com", "cylex.us.com", "wikipedia.org", "indeed.com", "glassdoor.com", "bloomberg.com",
               "crunchbase.com", "porch.com", "birdeye.com", "loc8nearyou.com", "allbiz.com", "bisprofiles.com",
               "corporationwiki.com", "opengovus.com", "govtribe.com", "sec.gov", "faqs.org", "zaubacorp.com",
               "ycharts.com", "rocketreach.co", "apollo.io", "signalhire.com", "lusha.com", "datanyze.com",
               "cbinsights.com", "pitchbook.com", "owler.com", "craft.co", "companiesmarket.com", "mapcarta.com",
               "waze.com", "foursquare.com", "tripadvisor.com", "expedia.com", "booking.com", "hotels.com",
               "kayak.com", "realtor.com", "zillow.com", "trulia.com", "apartments.com", "cars.com", "cargurus.com",
               "autotrader.com", "carfax.com", "dealerrater.com", "npiregistry.cms.hhs.gov", "npidb.org", "npino.com",
               "hipaaspace.com", "vitals.com", "webmd.com", "sharecare.com", "ratemds.com", "doximity.com",
               "findagrave.com", "legacy.com", "linkedin.com", "pinterest.com", "reddit.com", "quora.com",
               "medium.com", "yellowbook.com", "local.com", "citysearch.com", "merchantcircle.com", "brownbook.net",
               "ezlocal.com", "hotfrog.com", "showmelocal.com", "storeboard.com", "n49.com", "spoke.com",
               "infobel.com", "kompass.com", "dandb.com", "insiderpages.com", "judysbook.com", "us-business.info",
               "bizstanding.com", "companies.findthecompany.com", "dexknows.com", "yellowpagesdirectory.com",
               "carrierdetails.com", "safer.fmcsa.dot.gov", "truckingdatabase.com", "quicktransportsolutions.com",
               "fmcsa.dot.gov", "usaspending.gov", "sam.gov", "sba.gov", "federalpay.org", "prospublica.org",
               "projects.propublica.org", "guidestar.org", "causeiq.com", "charitynavigator.org", "irs.gov"}
PHONE = re.compile(r"\(?\b(\d{3})\)?[\s.\-]*(\d{3})[\s.\-]*(\d{4})\b")
STOP = {"llc", "inc", "co", "corp", "corporation", "company", "the", "and", "of", "ltd", "pllc", "pc", "pa", "lp",
        "llp", "group", "services", "service", "enterprises", "dba", "incorporated", "limited"}


def domain(url):
    host = (urlparse(url).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def skip(url):
    d = domain(url)
    if not d or d.endswith(".gov") or d.endswith(".mil"):
        return True
    return any(d == x or d.endswith("." + x) for x in DIRECTORIES | enrich._PLATFORMS)


def words(name):
    return [w for w in re.findall(r"[a-z0-9]+", (name or "").lower()) if w not in STOP and len(w) > 1]


def fetch(url, limit=400_000):
    try:
        with urlopen(url, headers={"User-Agent": UA}, timeout=12) as r:
            if "html" not in (r.headers.get("Content-Type") or "html"):
                return None, url
            return r.read(limit).decode("utf-8", "replace"), r.geturl()
    except Exception:  # noqa: BLE001
        return None, url


def text_of(html):
    html = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", html)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).lower()


def evidence(biz, page, panel_site):
    """Why this page is the business's own site, or None."""
    phones = {re.sub(r"\D", "", p)[-10:] for p in biz["phones"] if p and len(re.sub(r"\D", "", p)) >= 10}
    found = {"".join(m) for m in PHONE.findall(page)}
    if phones & found:
        return "phone"
    zip5, num = biz["zip"][:5], (re.match(r"^\s*(\d+)", biz["address"] or "") or [None, None])[1]
    if zip5 and num and zip5 in page and re.search(rf"\b{num}\b", page):
        return "address"
    w = words(biz["name"])
    city = (biz["city"] or "").lower()
    if panel_site and w and city and city in page and sum(1 for x in w if re.search(rf"\b{re.escape(x)}\b", page)) >= min(2, len(w)):
        return "name + city (business panel)"
    return None


def contact_link(html, base):
    for m in re.finditer(r'(?is)<a[^>]+href=["\']([^"\'#]+)["\'][^>]*>(.*?)</a>', html):
        href, label = m.group(1), re.sub(r"<[^>]+>", "", m.group(2)).lower()
        if "contact" in href.lower() or "contact" in label or "about" in label:
            u = urljoin(base, href)
            if domain(u) == domain(base):
                return u
    return None


def search_one(key, biz, state_name):
    """(result or {} for a miss, searched?)"""
    q = f"{biz['name']} {biz['city'] or ''} {state_name}"
    data = serper_raw(key, q)   # the raw response: its business panel names the company's own site
    panel = ((data.get("knowledgeGraph") or {}).get("website") or "").strip()
    cands = []
    if panel and not skip(panel):
        cands.append((panel, True))
    for o in (data.get("organic") or [])[:6]:
        link = o.get("link") or ""
        if link and not skip(link):
            root = f"{urlparse(link).scheme}://{urlparse(link).hostname}/"
            if all(domain(root) != domain(c) for c, _ in cands):
                cands.append((root, domain(root) == domain(panel) if panel else False))
    for url, from_panel in cands[:3]:
        html, final = fetch(url)
        if not html or skip(final):
            continue
        why = evidence(biz, text_of(html), from_panel)
        if not why:
            c = contact_link(html, final)
            if c:
                html2, _ = fetch(c)
                if html2:
                    why = evidence(biz, text_of(html2), from_panel)
        if why:
            home = f"{urlparse(final).scheme}://{urlparse(final).hostname}/"
            return {"website": home, "evidence": why}
    return {}


def serper_raw(key, query):
    import json
    import urllib.error
    req = json.dumps({"q": query, "gl": "us", "num": 10}).encode()
    for attempt in range(4):
        try:
            with urlopen("https://google.serper.dev/search", data=req,
                         headers={"X-API-KEY": key, "Content-Type": "application/json"}, timeout=30) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code >= 500 and attempt < 3:
                time.sleep(2 ** (attempt + 1))
                continue
            raise RuntimeError(f"Serper {e.code}: {e.read()[:200].decode('utf-8', 'replace')}") from None
        except (urllib.error.URLError, ConnectionError, TimeoutError, json.JSONDecodeError):
            if attempt == 3:
                raise
            time.sleep(2 ** (attempt + 1))
    return {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    state = ap.parse_args().state.upper()
    key = os.environ.get("SERPER_API_KEY", "").strip()
    limit = int(os.environ.get("WEBSITE_FIND_LIMIT") or 0)
    minutes = float(os.environ.get("WEBSITE_FIND_MINUTES") or 0)
    deadline = time.time() + 60 * minutes if minutes else None
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cache = enrich.state_get(cur, CACHE, {})
        cur.execute("""select b.biz_key, b.name, b.city, coalesce(b.zip, ''), b.address,
                              array_remove(array[b.phone, b.site_phone, s.data ->> 'phone'], null)
                       from businesses b
                       left join business_sources s on s.biz_key = b.biz_key and s.source = 'fmcsa'
                       where b.state = %s and coalesce(b.website, '') = '' and not b.is_individual
                         and coalesce(b.est_method, '') <> 'branch'
                       order by b.est_revenue_mid desc nulls last""", (state,))
        rows = [dict(zip(["biz_key", "name", "city", "zip", "address", "phones"], r)) for r in cur.fetchall()]
        conn.commit()
        todo = [r for r in rows if r["biz_key"] not in cache][:limit]
        print(f"website_find: {len(rows):,} {state} businesses without a website; searching {len(todo):,}", flush=True)
        searched, found, why = 0, 0, {}
        if key and todo:
            name = states.name(state)
            for start in range(0, len(todo), 200):
                if deadline and time.time() > deadline:
                    print("website_find: time's up for this run", flush=True)
                    break
                chunk = todo[start:start + 200]
                with ThreadPoolExecutor(WORKERS) as pool:
                    results = list(pool.map(lambda b: (b, _safe(key, b, name)), chunk))
                stop = False
                for b, (res, err) in results:
                    if err:
                        print(f"website_find: search failed ({err}); stopping", flush=True)
                        stop = True
                        continue
                    searched += 1
                    cache[b["biz_key"]] = res
                    if res:
                        found += 1
                        why[res["evidence"]] = why.get(res["evidence"], 0) + 1
                enrich.state_set(cur, CACHE, cache)
                conn.commit()
                if stop:
                    break
            print(f"website_find: searched {searched:,}, confirmed websites for {found:,} "
                  f"({100 * found / max(searched, 1):.0f}%) by {why}; ≈ ${searched * SEARCH_PRICE:.2f} of searches", flush=True)
        cur.execute("select biz_key from businesses where state = %s", (state,))
        keys = {r[0] for r in cur.fetchall()}
        out = {k: v for k, v in cache.items() if v and k in keys}
        enrich.save(cur, state, "website_find", out)
        n = enrich.apply_found_websites(cur, state)
        conn.commit()
        print(f"website_find: {len(out):,} confirmed websites on file for {state}; {n:,} added to listings", flush=True)


def _safe(key, biz, name):
    try:
        return search_one(key, biz, name), None
    except RuntimeError as e:
        return None, str(e)
    except Exception:  # noqa: BLE001  (one odd page shouldn't stop the run: counted as a miss)
        return {}, None


if __name__ == "__main__":
    sys.exit(main())
