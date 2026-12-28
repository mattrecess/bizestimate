"""Owners' direct contact details, a few each night: People Data Labs' person lookup for the owners we know.

    DATABASE_URL=... PDL_API_KEY=... python etl/owner_contacts.py --state OK

The same lookup the site's "Show contact info" button does (web/lib/pdl.ts), saved to the same table
(owner_contacts), so the button then shows them at once, under the site's usual rules: signed-in users only,
owners' phone numbers only for Pro users who accepted the contact-use terms, and nothing for businesses that
asked to be left out. Most valuable companies first, owners never looked up (or looked up 180+ days ago).
NIGHTLY (default 3) a run and MONTHLY (default 90) a calendar month, inside PDL's free 100 a month with room
for the button. Work emails only; licensed data, no scraping. The log has counts only (it is public).
"""
import argparse
import datetime
import json
import os
import urllib.error
import urllib.parse
import urllib.request

import psycopg

import enrich
from load import database_url

ENDPOINT = "https://api.peopledatalabs.com/v5/person/enrich"
MIN_LIKELIHOOD = 6
NIGHTLY = int(os.environ.get("PDL_NIGHTLY_LIMIT") or 3)
MONTHLY = int(os.environ.get("PDL_MONTHLY_LIMIT") or 90)
STATE_KEY = "pdl_nightly"


def as_list(v):
    return v if isinstance(v, list) else [v] if v else []


def text(v):
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        return v.get("address") if isinstance(v.get("address"), str) else v.get("number") if isinstance(v.get("number"), str) else None
    return None


def lookup(key, owner, company, city):
    """Mirrors lookupOwner() in web/lib/pdl.ts. None when PDL refuses (out of credits, bad key)."""
    params = {"name": owner, "company": company, "region": "oklahoma", "country": "united states",
              "min_likelihood": str(MIN_LIKELIHOOD), "titlecase": "true"}
    if city:
        params["locality"] = city.lower()
    req = urllib.request.Request(f"{ENDPOINT}?{urllib.parse.urlencode(params)}", headers={"X-Api-Key": key})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            body = json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return {"found": False, "emails": [], "phones": []}   # no match (not charged)
        print(f"owner_contacts: People Data Labs refused ({e.code}); stopping for this run", flush=True)
        return None
    d = body.get("data") or {}
    emails = {}
    if text(d.get("work_email")):
        emails[text(d["work_email"]).lower()] = "work"
    for e in as_list(d.get("emails")):
        if isinstance(e, dict) and e.get("type") == "personal":
            continue   # work addresses only
        v = text(e)
        if v and v.lower() not in emails:
            emails[v.lower()] = "work" if isinstance(e, dict) and e.get("type") in ("professional", "current_professional") else "other"
    phones = {}
    if text(d.get("mobile_phone")):
        phones[text(d["mobile_phone"])] = "mobile"
    for p in as_list(d.get("phone_numbers")):
        v = text(p)
        if v and v not in phones:
            phones[v] = "phone"
    linkedin = text(d.get("linkedin_url"))
    return {"found": bool(emails or phones or linkedin), "name": d.get("full_name"), "title": d.get("job_title"),
            "emails": [{"value": v, "kind": k} for v, k in emails.items()],
            "phones": [{"value": v, "kind": k} for v, k in phones.items()],
            "linkedin": (linkedin if linkedin.startswith("http") else f"https://{linkedin}") if linkedin else None,
            "likelihood": body.get("likelihood")}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    state = ap.parse_args().state.upper()
    key = os.environ.get("PDL_API_KEY", "").strip()
    if not key:
        print("owner_contacts: needs the PDL_API_KEY repository secret; skipped", flush=True)
        return
    month = datetime.date.today().strftime("%Y-%m")
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("""create table if not exists owner_contacts (
            biz_key text primary key, data jsonb not null, found boolean not null, fetched_at timestamptz not null default now())""")
        conn.commit()
        used = enrich.state_get(cur, STATE_KEY, {})
        done = used.get(month, 0)
        room = min(NIGHTLY, MONTHLY - done)
        if room <= 0:
            print(f"owner_contacts: this month's {MONTHLY} lookups are used; next month", flush=True)
            return
        cur.execute("select to_regclass('contact_optouts') is not null")
        optouts = cur.fetchone()[0]
        cur.execute(f"""
            select b.biz_key, b.owner_name, b.name, b.city from businesses b
            where b.state = %s and coalesce(b.owner_name, '') <> '' and coalesce(b.est_method, '') <> 'branch'
              and not b.is_individual and not b.is_nonprofit
              and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ('sec', 'public_listed'))
              and not exists (select 1 from owner_contacts o where o.biz_key = b.biz_key and o.fetched_at > now() - interval '180 days')
              {"and not exists (select 1 from contact_optouts x where x.biz_key = b.biz_key)" if optouts else ""}
            order by b.est_value_mid desc nulls last, b.est_revenue_mid desc nulls last
            limit %s""", (state, room))
        todo = cur.fetchall()
        looked = found = with_email = with_phone = 0
        for biz_key, owner, company, city in todo:
            result = lookup(key, owner, company, city)
            if result is None:
                break
            looked += 1
            found += result["found"]
            with_email += bool(result["emails"])
            with_phone += bool(result["phones"])
            cur.execute("""insert into owner_contacts (biz_key, data, found) values (%s, %s, %s)
                           on conflict (biz_key) do update set data = excluded.data, found = excluded.found, fetched_at = now()""",
                        (biz_key, json.dumps(result), result["found"]))
            conn.commit()
        used[month] = done + looked
        enrich.state_set(cur, STATE_KEY, {month: used[month]})
        print(f"owner_contacts: looked up {looked} owners: {found} matched, {with_email} with a work email, "
              f"{with_phone} with a phone ({used[month]} of {MONTHLY} this month)", flush=True)


if __name__ == "__main__":
    main()
