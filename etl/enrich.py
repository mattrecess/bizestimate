"""Shared plumbing for public-record sources (SEC, Form 990, FDIC, SBA loans, contracts, ...).

Each source module fetches its records, matches them to listed businesses (matching.match_entities)
and calls save() with one JSON object per business. Profiles show those objects; sources that report
actual revenue also feed apply_reported(), which replaces our estimate with the reported figure.
"""
import json
import re
from collections import Counter

from benchmarks import load_benchmarks, lookup
from brokers import PATTERN, is_broker
from margins import Margins

# Sources whose "revenue" is the business's own reported figure, most trusted first.
REPORTED = ["sec", "fdic", "ncua", "irs990"]
REPORTED_RANGE = (0.95, 1.05)


def businesses(cur, state):
    cur.execute("select biz_key, name, coalesce(address, ''), coalesce(city, ''), coalesce(zip, '') "
                "from businesses where state = %s", (state,))
    return [dict(zip(["biz_key", "name", "address", "city", "zip"], r)) for r in cur.fetchall()]


def save(cur, state, source, rows):
    """Replace one source's records for a state: rows = {biz_key: dict}."""
    # Concurrent runs (full pipeline and a quick workflow) take turns.
    cur.execute("lock table business_sources in share row exclusive mode")
    cur.execute("delete from business_sources s where s.source = %s and not exists "
                "(select 1 from businesses b where b.biz_key = s.biz_key and b.state <> %s)", (source, state))
    with cur.copy("copy business_sources (biz_key, source, data) from stdin") as cp:
        for key, data in rows.items():
            cp.write_row((key, source, json.dumps(data, default=str)))
    print(f"{source}: saved records for {len(rows):,} businesses", flush=True)


def apply_reported(cur, state):
    """Use reported revenue (SEC, bank call reports, Form 990) in place of our estimate."""
    # A Form 990 filer is a nonprofit, whatever its loan application said: the site leaves nonprofits
    # out of the map and list unless asked (web/lib/queries.ts).
    cur.execute("""update businesses b set is_nonprofit = true from business_sources s
                   where s.biz_key = b.biz_key and s.source = 'irs990' and b.state = %s and not b.is_nonprofit""", (state,))
    if cur.rowcount:
        print(f"Nonprofits flagged from Form 990 filings: {cur.rowcount:,}", flush=True)
    cur.execute("""
        select distinct on (s.biz_key) s.biz_key, s.source, s.data, b.naics, b.est_method, b.est_revenue_mid
        from business_sources s join businesses b on b.biz_key = s.biz_key
        where b.state = %s and s.source = any(%s) and (s.data ->> 'revenue') is not null
          and coalesce(b.est_method, '') <> 'verified'   -- figures we've been told and may show win
        order by s.biz_key, array_position(%s, s.source)""", (state, REPORTED, REPORTED))
    margins, bench = Margins(), load_benchmarks()
    lo, hi = REPORTED_RANGE
    updates = []
    for key, source, data, naics, method, cur_rev in cur.fetchall():
        revenue = float(data["revenue"])
        if revenue <= 0:
            continue
        if data.get("ebitda") is not None:
            ebitda = float(data["ebitda"])
        else:
            ebitda = revenue * margins.margin(naics, revenue)
        if method == "reported" and cur_rev is not None and round(float(cur_rev)) == round(revenue):
            continue
        updates.append((round(revenue * lo), round(revenue), round(revenue * hi),
                        round(ebitda * lo), round(ebitda), round(ebitda * hi),
                        round(ebitda / revenue, 4), key))
    cur.executemany("""
        update businesses set est_revenue_low = %s, est_revenue_mid = %s, est_revenue_high = %s,
            est_ebitda_low = %s, est_ebitda_mid = %s, est_ebitda_high = %s, est_ebitda_margin = %s,
            est_method = 'reported', est_confidence = 'high'
        where biz_key = %s""", updates)
    print(f"Reported financials applied: {len(updates):,} updated", flush=True)


def apply_known(cur, state):
    """Figures we've been told and may show (known_financials.is_public) replace the estimate.
    Private ones change nothing on the site; they're only used to measure accuracy."""
    cur.execute("""
        update businesses b set
            est_revenue_low = k.revenue, est_revenue_mid = k.revenue, est_revenue_high = k.revenue,
            est_ebitda_low = k.ebitda, est_ebitda_mid = k.ebitda, est_ebitda_high = k.ebitda,
            est_ebitda_margin = case when k.revenue > 0 then round(k.ebitda / k.revenue, 4) end,
            est_method = 'verified', est_confidence = 'high'
        from known_financials k
        where k.biz_key = b.biz_key and k.is_public and k.revenue is not null and k.ebitda is not null
          and b.state = %s""", (state,))
    print(f"Verified figures applied: {cur.rowcount:,}", flush=True)


# Roles that make someone the owner for our purposes, best first.
OWNER_ROLES = ["owner", "co-owner", "founder", "co-founder", "president", "ceo", "chief executive", "principal", "managing partner"]


# Sites that host many unrelated businesses' own pages: sharing one of these says nothing about a chain.
_PLATFORMS = {"facebook.com", "instagram.com", "linkedin.com", "yelp.com", "wixsite.com", "square.site", "godaddysites.com",
              "business.site", "weebly.com", "wordpress.com", "blogspot.com", "google.com", "squarespace.com", "myshopify.com",
              "yellowpages.com", "mapquest.com", "nextdoor.com", "x.com", "twitter.com", "tiktok.com", "youtube.com",
              "wix.com", "site123.me", "ueniweb.com", "carrd.co", "linktr.ee", "bbb.org", "manta.com", "alignable.com",
              # booking, ordering and directory sites (one page per business, run by someone else)
              "glossgenius.com", "hub.biz", "edan.io", "placeweb.site", "poi.place", "amazon.com", "vagaro.com", "booksy.com",
              "schedulicity.com", "setmore.com", "mindbodyonline.com", "squareup.com", "toasttab.com", "clover.com",
              "doordash.com", "grubhub.com", "ubereats.com", "opentable.com", "homeadvisor.com", "angi.com", "thumbtack.com",
              "houzz.com", "etsy.com", "ebay.com", "styleseat.com", "fresha.com", "zocdoc.com", "healthgrades.com",
              "chownow.com", "menufy.com", "beyondmenu.com", "restaurantji.com", "business.page", "webnode.page",
              "jimdosite.com", "strikingly.com", "mystrikingly.com", "godaddy.com", "netlify.app", "vercel.app",
              "github.io", "sites.google.com", "page.link", "yolasite.com", "webs.com", "tripod.com", "ihoststudio.com"}
CHAIN_MIN = 3   # listed businesses sharing one website before it counts as a chain's or franchisor's site


def site_domain(url):
    host = re.sub(r"^[a-z]+://", "", (url or "").strip().lower()).split("/")[0].split(":")[0].removeprefix("www.")
    parts = host.split(".")
    return ".".join(parts[-2:]) if len(parts) >= 2 else None


def chain_sites(cur):
    """{domain: the franchisor's or chain's own biz_key (or None)} for websites shared by several listed businesses in
    any state. Those are franchise or chain locations: the people on that site (founder, team) are the chain's, not
    the location owner's. The chain's own business is the largest one whose name starts with the site's name."""
    cur.execute("""select website, biz_key, name, coalesce(est_revenue_mid, 0), coalesce(est_method, '') from businesses
                   where coalesce(website, '') <> '' and not is_individual and est_method is distinct from 'branch'""")
    groups = {}
    for site, key, name, rev, method in cur.fetchall():
        d = site_domain(site)
        # The chain's own company has records of its own (retirement plan, reported figures), not an industry average
        # like its look-alike locations ("Chester's Chicken" x14).
        if d and d not in _PLATFORMS:
            groups.setdefault(d, []).append((key, name or "", float(rev) if method != "industry_average" else -1.0))
    out = {}
    for d, rows in groups.items():
        if len(rows) < CHAIN_MIN:
            continue
        stem = re.sub(r"[^a-z0-9]", "", d.split(".")[0])
        own = [r for r in rows if len(stem) >= 4 and r[2] >= 0 and re.sub(r"[^a-z0-9]", "", r[1].lower()).startswith(stem)]
        out[d] = max(own, key=lambda r: r[2])[0] if own else None
    return out


def chain_people(cur, chains):
    """{domain: names} of people who show up for 2+ businesses sharing one chain website (as owner, founder or
    team): the chain's people (Ted's Cafe's founder on every location), not one location's owner. An insurance
    agent's own page on the insurer's site names a different person at each agency, so it isn't affected."""
    cur.execute("""select b.website, b.owner_name, s.data from businesses b
                   left join business_sources s on s.biz_key = b.biz_key and s.source = 'website_profile'
                   where coalesce(b.website, '') <> '' and not b.is_individual""")
    seen = {}
    for site, owner, prof in cur.fetchall():
        d = site_domain(site)
        if d not in chains:
            continue
        prof = prof or {}
        names = {_name_key(n) for n in [owner, prof.get("founder"), *[t.get("name") for t in prof.get("team") or []]] if n}
        for n in names - {None}:
            seen.setdefault((d, n), 0)
            seen[(d, n)] += 1
    out = {}
    for (d, n), c in seen.items():
        if c >= 2:
            out.setdefault(d, set()).add(n)
    return out


def _name_key(name):
    p = _parts(name)
    return f"{p[0]} {p[1]}" if p else None


def chain_person(website, name, people):
    """This name is one of the chain's people on this business's (shared) website."""
    d = site_domain(website)
    return bool(name and d in people and _name_key(name) in people[d])


def chain_location(key, website, chains, src=None):
    """A franchise or chain location: SBA records it as a franchise, or it shares a chain's website (and isn't the
    chain's own business)."""
    if src and (src.get("sba") or {}).get("franchise"):
        return True
    d = site_domain(website)
    return bool(d and d in chains and chains[d] != key)


def _owner_rank(title):
    t = (title or "").lower()
    return next((i for i, r in enumerate(OWNER_ROLES) if r in t), None)


def apply_found_websites(cur, state):
    """Websites confirmed by website_find.py, on listings that have none (a load rebuilds websites from map data,
    so this runs after each load too). Returns how many listings got one."""
    cur.execute("""update businesses b set website = s.data ->> 'website'
                   from business_sources s
                   where s.biz_key = b.biz_key and s.source = 'website_find' and b.state = %s
                     and coalesce(b.website, '') = '' and coalesce(s.data ->> 'website', '') <> ''""", (state,))
    return cur.rowcount


def apply_owners(cur, state):
    """Fill in owners we don't have from people found since the load: the company's own website
    (website_profile team) and Google search results (owner_search). Never overwrites an owner."""
    chains = chain_sites(cur)
    people = chain_people(cur, chains)
    cur.execute("""
        select b.biz_key, s.source, s.data, b.website from businesses b
        join business_sources s on s.biz_key = b.biz_key and s.source in ('owner_search', 'owner_lookup', 'website_profile', 'people_search')
        where b.state = %s and coalesce(b.owner_name, '') = ''""", (state,))
    best = {}
    for key, source, data, website in cur.fetchall():
        own_site = not chain_location(key, website, chains)
        # owner_lookup: the site's "Search the web for the owner" button (web/app/api/owner-search).
        if source in ("owner_search", "owner_lookup") and data.get("name"):
            cands = [(-1, data["name"], data.get("title") or "Owner", data.get("url"))]   # asked for the owner directly
        else:
            people = data.get("team") or data.get("people") or []
            cands = [(r, p["name"], p["title"], p.get("url")) for p in people
                     if (r := _owner_rank(p.get("title"))) is not None]
        for c in cands:
            if is_broker(c[3]):
                continue   # nothing taken from a contact-data broker's page (brokers.py)
            if not own_site and chain_person(website, c[1], people):
                continue   # a franchise location: the chain's founder or team, shown on every location's site
            if key not in best or c[0] < best[key][0]:
                best[key] = c
    cur.executemany("update businesses set owner_name = %s, owner_title = %s, owner_source = %s where biz_key = %s",
                    [(name, title[:60], url, key) for key, (_, name, title, url) in best.items()])
    print(f"Owners filled from websites and search results: {len(best):,}", flush=True)
    # Owners taken earlier from a chain's website for one of its franchise locations (the chain's founder or CEO shown
    # as each location's owner) are removed.
    cur.execute("""select biz_key, website, owner_name from businesses
                   where state = %s and coalesce(owner_name, '') <> '' and coalesce(website, '') <> ''
                     and biz_key not in (select biz_key from known_owners)""", (state,))
    wrong = [(k,) for k, site, name in cur.fetchall() if chain_location(k, site, chains) and chain_person(site, name, people)]
    cur.executemany("update businesses set owner_name = null, owner_title = null, owner_source = null where biz_key = %s", wrong)
    if wrong:
        print(f"Owners removed (the chain's people, on a franchise location): {len(wrong):,}", flush=True)
    # The same for what the website reading kept for a franchise location: the chain's founder, team and founding year
    # (its description of what the business does still fits the location).
    cur.execute("""select b.biz_key, b.website, s.data ->> 'founder' from businesses b join business_sources s on s.biz_key = b.biz_key
                   where b.state = %s and s.source = 'website_profile'
                     and (s.data ? 'founder' or s.data ? 'team' or s.data ? 'founded_year')""", (state,))
    locs = [(k,) for k, site, founder in cur.fetchall()
            if chain_location(k, site, chains) and (not founder or chain_person(site, founder, people))]
    cur.executemany("""update business_sources set data = data - 'founder' - 'team' - 'founded_year'
                       where biz_key = %s and source = 'website_profile'""", locs)
    if locs:
        print(f"Chain founder, team and founding year removed from franchise locations' website readings: {len(locs):,}", flush=True)
    # Owners found earlier on a contact-data broker's page are removed (brokers.py).
    cur.execute("update businesses set owner_name = null, owner_title = null, owner_source = null "
                "where state = %s and owner_source ~* %s", (state, PATTERN.pattern))
    if cur.rowcount:
        print(f"Owners removed (sourced from a contact-data broker): {cur.rowcount:,}", flush=True)
    # Owners entered by hand in /admin win over everything found automatically.
    cur.execute("""update businesses b set owner_name = k.owner_name, owner_title = coalesce(k.owner_title, 'Owner'),
                       owner_source = null
                   from known_owners k where k.biz_key = b.biz_key and b.state = %s
                     and (b.owner_name, b.owner_title) is distinct from (k.owner_name, coalesce(k.owner_title, 'Owner'))""", (state,))
    print(f"Owners entered by hand applied: {cur.rowcount:,}", flush=True)


def state_get(cur, key, default):
    cur.execute("select value from etl_state where key = %s", (key,))
    row = cur.fetchone()
    return row[0] if row else default


def state_set(cur, key, value):
    """Saved and committed at once, so an interrupted run never loses it (e.g. paid-for results)."""
    cur.execute("insert into etl_state (key, value, updated_at) values (%s, %s, now()) "
                "on conflict (key) do update set value = excluded.value, updated_at = now()",
                (key, json.dumps(value, default=str)))
    cur.connection.commit()


def label(naics):
    return lookup(load_benchmarks(), naics or "")[1]["label"]


# "Likely to sell": points per signal, summed and capped at 100.
SELL_POINTS = {"age40": 30, "age25": 22, "age15": 12, "founder": 20, "no_successor": 10, "shrinking": 15,
               "next_gen": -10, "sold": -40}


def _years_in_business(src, shared_site=False, chain=False):
    """Earliest year a record shows the business existed. On a website several businesses share, its registration date
    is the chain's or the insurer's, not this location's; on a franchise location, nor is the founding year its site
    gives."""
    founded = src.get("founded") or {}
    if shared_site:
        ev = {k: v for k, v in (founded.get("evidence") or {}).items() if k != "Website registered"}
        founded = {"year": min(ev.values())} if ev else {}
    years = [y for y in (founded.get("year"), (src.get("fdic") or {}).get("founded"),
                         (src.get("fmcsa") or {}).get("registered"),
                         None if chain else (src.get("website_profile") or {}).get("founded_year"),
                         (src.get("form5500_people") or {}).get("plan_started"))
             if isinstance(y, int) and 1850 < y <= 2026]
    return min(years) if years else None


def _parts(name):
    words = [w for w in (name or "").upper().replace(".", " ").split() if len(w) > 1 and w not in ("JR", "SR", "II", "III")]
    return (words[0], words[-1]) if len(words) >= 2 else None


# Surnames that are also ordinary words in business names; a match on these says nothing about the family.
_NAME_WORDS = {"AMERICAN", "NATIONAL", "GENERAL", "UNITED", "STATE", "CITY", "WEST", "EAST", "NORTH", "SOUTH", "SERVICE",
               "SERVICES", "BANK", "HOME", "PARK", "HILL", "LAKE", "RIVER", "STONE", "WOOD", "BROOK", "FIELD", "LANE",
               "WELL", "WELLS", "GREEN", "WHITE", "BLACK", "BROWN", "GOLD", "SILVER", "STAR", "TRUE", "BEST", "GOOD",
               "CHURCH", "CENTER", "CENTRAL", "FIRST", "SECOND", "GRAND", "GREAT", "ROYAL", "PRICE", "COST", "LONG"}


def family_named(business, person):
    """The person's surname is a word of the business name ("Smith Plumbing" / "John Smith"): a business still run by
    the family it's named after (the founder or the next generation)."""
    p = _parts(person)
    if not p or len(p[1]) < 3 or p[1] in _NAME_WORDS:
        return False
    words = set(re.sub(r"[^A-Z ]", " ", (business or "").upper().replace("'S", "")).split())
    return p[1] in words


def sell_signals(row, src, headcounts, this_year):
    """(score, [signal text]) for one business, or (None, []) where it doesn't apply."""
    if row["is_nonprofit"] or row["est_method"] == "branch" or src.get("sec") or src.get("fdic") or src.get("ncua") or src.get("irs990"):
        return None, []
    points, signals = 0, []
    founded = _years_in_business(src, row.get("shared_site"), row.get("chain"))
    age = this_year - founded if founded else None
    if age is not None:
        key = "age40" if age >= 40 else "age25" if age >= 25 else "age15" if age >= 15 else None
        if key:
            points += SELL_POINTS[key]
            signals.append(f"In business {age} years (since {founded})")
    chain = row.get("chain")
    # A franchise location's website is the chain's: its founder and team say nothing about who runs this location.
    profile = {} if chain else (src.get("website_profile") or {})
    owner, founder = _parts(row["owner_name"]), _parts(profile.get("founder"))
    founder_led = (owner and founder and owner == founder) or (not chain and (row["owner_title"] or "").lower().startswith("founder"))
    # The person who filed its formation decades ago is still one of its officers (a filing service or lawyer
    # forms most companies, so a match is the founder).
    filing = src.get("state_filing") or {}
    formers = {_parts(p["name"]) for p in filing.get("people") or [] if p.get("role", "").lower() in ("organizer", "incorporator")} - {None}
    if not founder_led and formers and age and age >= 20 and filing.get("formed") == founded:
        founder_led = any(p.get("officer") and _parts(p["name"]) in formers for p in filing.get("people") or [])
    if founder_led and age and age >= 20:
        points += SELL_POINTS["founder"]
        signals.append(f"Founder still runs it after {age} years")
    elif age and age >= 20:
        # Without a website reading (Oklahoma's paid step), the free evidence: the owner, or whoever signs its
        # retirement-plan filings (Form 5500), carries the surname the business is named after.
        signer = ((src.get("form5500_people") or {}).get("signer") or {}).get("name")
        # and the officers on its state registration (etl/state_filings.py; not its agent or the filer)
        officers = [p["name"] for p in (src.get("state_filing") or {}).get("people") or [] if p.get("officer")]
        who = next((n for n in (row["owner_name"], signer, *officers) if family_named(row.get("name"), n)), None)
        if who:
            points += SELL_POINTS["founder"]
            signals.append(f"Still run by the {_parts(who)[1].title()} family it's named after, {age} years on")
    team = [p for p in profile.get("team") or [] if _parts(p.get("name"))]
    if owner and team:
        family = [p for p in team if _parts(p["name"])[1] == owner[1] and _parts(p["name"])[0] != owner[0]]
        if family:
            points += SELL_POINTS["next_gen"]
            signals.append(f"Family in the business ({family[0]['name']}, {family[0]['title']})")
        elif age and age >= 25:
            points += SELL_POINTS["no_successor"]
            signals.append("No family successor named on its website")
    if len(headcounts) >= 2:
        latest_year, latest = headcounts[-1]
        peak_year, peak = max(headcounts[:-1], key=lambda h: h[1])
        if peak >= 10 and latest <= 0.8 * peak and latest_year - peak_year <= 4:
            points += SELL_POINTS["shrinking"]
            signals.append(f"Headcount down {round(100 * (1 - latest / peak))}% since {peak_year} (retirement plan filings)")
    deal = src.get("deal")
    deal_year = int(str(deal["date"])[:4]) if deal and deal.get("date") else None
    if deal and (deal_year is None or this_year - deal_year <= 5):
        points += SELL_POINTS["sold"]
        verb = "Acquired by" if deal.get("type") in ("acquisition", "merger") else "Investment from"
        signals.append(f"{verb} {deal['buyer']}{f' ({deal_year})' if deal_year else ''}")
    changed = (src.get("sba") or {}).get("ownership_change_year")
    if changed and this_year - int(changed) <= 5 and not deal:
        points += SELL_POINTS["sold"]
        signals.append(f"Changed hands recently (SBA-financed purchase, FY{changed})")
    if not signals:
        return None, []
    return max(0, min(100, points)), signals


def apply_signals(cur, state):
    """Score every business for signs it may sell soon (age, founder-led, no successor, shrinking)."""
    import datetime
    this_year = datetime.date.today().year
    chains = chain_sites(cur)
    cur.execute("""
        select b.biz_key, b.owner_name, b.owner_title, b.is_nonprofit, coalesce(b.est_method, ''), b.name, b.website,
               (select jsonb_object_agg(s.source, s.data) from business_sources s where s.biz_key = b.biz_key),
               (select jsonb_agg(jsonb_build_array(h.year, h.employees) order by h.year) from headcounts h
                where h.biz_key = b.biz_key and h.source = 'form5500'),
               b.sell_score,
               (select jsonb_build_object('buyer', t.buyer, 'date', t.deal_date, 'type', t.deal_type) from transactions t
                where t.biz_key = b.biz_key order by t.deal_date desc nulls last limit 1)
        from businesses b where b.state = %s""", (state,))
    rows = cur.fetchall()
    counts = {"scored": 0, "high": 0}
    cur.execute("drop table if exists sell_stage")   # (a caller running several states in one transaction)
    cur.execute("create temp table sell_stage (biz_key text primary key, score smallint, signals jsonb) on commit drop")
    with cur.copy("copy sell_stage (biz_key, score, signals) from stdin") as cp:
        for key, owner, title, nonprofit, method, name, website, src, heads, old, deal in rows:
            src = {**(src or {}), **({"deal": deal} if deal else {})}
            loc = chain_location(key, website, chains, src)
            row = {"owner_name": owner, "owner_title": title, "is_nonprofit": nonprofit, "est_method": method, "name": name,
                   # the chain's (or insurer's) site describes the chain: its founder, team and age aren't this location's
                   "chain": loc,
                   # a shared website's registration date is the chain's (or insurer's), never this location's age
                   "shared_site": loc}
            score, signals = sell_signals(row, src, [tuple(h) for h in heads or []], this_year)
            counts["scored"] += score is not None
            counts["high"] += (score or 0) >= 40
            if score is not None or old is not None:
                cp.write_row((key, score, json.dumps(signals) if signals else None))
    cur.execute("""update businesses b set sell_score = t.score, sell_signals = t.signals from sell_stage t
                   where b.biz_key = t.biz_key and (b.sell_score, b.sell_signals) is distinct from (t.score, t.signals)""")
    print(f"Sell signals: {counts['scored']:,} businesses scored, {counts['high']:,} at 40+ ({cur.rowcount:,} changed)", flush=True)


# Words that vary between spellings of one bank ("BancFirst", "BANCFIRST, N.A.", "The Bank of X, National Association").
_LENDER_NOISE = {"THE", "NA", "N", "A", "NATIONAL", "ASSOCIATION", "INC", "INCORPORATED", "CORP", "CORPORATION",
                 "CO", "COMPANY", "LLC", "FSB", "SSB", "DBA"}


def lender_key(name):
    words = re.sub(r"[^A-Z0-9 ]", " ", (name or "").upper().replace("&", " AND ")).split()
    return " ".join(w for w in words if w not in _LENDER_NOISE) or None


def apply_lenders(cur, state):
    """Rebuild business_lenders from PPP loans and SBA 7(a)/504 records (the lender filter)."""
    cur.execute("""select l.business_id, l.lender, extract(year from l.date_approved)::int, l.amount
                   from ppp_loans l join businesses b on b.id = l.business_id
                   where b.state = %s and coalesce(l.lender, '') <> ''""", (state,))
    rows = [(bid, lender, "ppp", "PPP", year, amount) for bid, lender, year, amount in cur.fetchall()]
    cur.execute("""select b.id, s.data -> 'loans' from business_sources s join businesses b on b.biz_key = s.biz_key
                   where b.state = %s and s.source = 'sba'""", (state,))
    for bid, loans in cur.fetchall():
        for loan in loans or []:
            if loan.get("lender"):
                rows.append((bid, loan["lender"], "sba", loan.get("program"), loan.get("fiscal_year"), loan.get("amount")))
    # One display name per bank: its most common spelling.
    spellings = {}
    for _, lender, *_ in rows:
        k = lender_key(lender)
        if k:
            spellings.setdefault(k, Counter())[lender.strip()] += 1
    names = {k: c.most_common(1)[0][0] for k, c in spellings.items()}
    cur.execute("delete from business_lenders where business_id in (select id from businesses where state = %s)", (state,))
    seen = set()
    with cur.copy("copy business_lenders (business_id, lender_key, lender, source, program, year, amount) from stdin") as cp:
        for bid, lender, source, program, year, amount in rows:
            k = lender_key(lender)
            if k and (bid, k, source, program, year) not in seen:
                seen.add((bid, k, source, program, year))
                cp.write_row((bid, k, names[k], source, program, year, amount))
    print(f"Lenders: {len(seen):,} business-bank links across {len(names):,} lenders", flush=True)


_PUB_SUFFIX = {"THE", "INC", "LLC", "CO", "CORP", "CORPORATION", "COMPANY", "INCORPORATED", "LTD", "PLC", "LP", "LLP", "USA", "US",
               "NA", "SA", "NV", "AG", "SE", "HOLDINGS", "HOLDING", "GROUP"}


def apply_public_listed(cur, state):
    """Mark businesses that are US-listed companies (or their units) the SEC step didn't match, as source
    'public_listed', so the map, lists and Top 100 leave them out like SEC filers (Dec 28: Exxon Mobil, Phillips 66,
    Devon Energy were on the map). Matched to public_companies (etl/public_companies.py) by the whole name over $5M
    estimated revenue, or by its first two significant words over $25M; never nonprofits, and not blank-check
    shells ("... Acquisition Corp"), whose names collide with ordinary ones. Small same-name businesses
    ("Oracle LLC", $0.2M) are not public companies and stay."""
    import re as _re
    from public_companies import key as _key
    norm = lambda n: "".join(w for w in _re.sub(r"[^A-Z0-9 ]", " ", (n or "").upper()).split() if w not in _PUB_SUFFIX)  # noqa: E731
    try:
        cur.execute("select key, name, ticker from public_companies where name !~* '\\m(acquisition|spac)\\M'")
    except Exception:  # noqa: BLE001 (no table yet)
        cur.connection.rollback()
        return
    pub = cur.fetchall()
    keys, full = {}, {}
    for k, n, t in pub:
        keys[k] = keys[k.replace(" ", "")] = (n, t)
        if norm(n):
            full[norm(n)] = (n, t)
    cur.execute("""select b.biz_key, b.name, coalesce(b.est_revenue_mid, 0) from businesses b
                   where b.state = %s and not b.is_nonprofit and not b.is_individual
                     and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = 'sec')""", (state,))
    rows = {}
    for biz_key, name, rev in cur.fetchall():
        rev = float(rev)
        hit = full.get(norm(name)) if rev >= 5e6 else None
        k = _key(name or "")
        if not hit and k and rev >= 25e6:
            hit = keys.get(k) or keys.get(k.replace(" ", ""))
        if hit:
            rows[biz_key] = {"listed_name": hit[0], "ticker": hit[1]}
    save(cur, state, "public_listed", rows)
