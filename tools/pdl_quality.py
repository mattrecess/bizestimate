"""Read-only: how good are the People Data Labs owner lookups we've saved (owner_contacts)? Counts only, never an
email, phone or name (the log is public). Run via the DB probe workflow (script: pdl_quality)."""
import os
import re

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
GENERIC = re.compile(r"@(gmail|yahoo|hotmail|outlook|aol|icloud|msn|live|cox|sbcglobal|att)\.", re.I)
dom = lambda u: re.sub(r"^www\.", "", re.sub(r"^https?://", "", (u or "").lower())).split("/")[0]
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select to_regclass('owner_contacts') is not null")
    if not cur.fetchone()[0]:
        print("no owner_contacts table: no lookups saved yet"); raise SystemExit
    cur.execute("""select o.found, o.data, b.website, b.owner_name from owner_contacts o join businesses b on b.biz_key = o.biz_key""")
    rows = cur.fetchall()
    n = len(rows); found = sum(1 for r in rows if r[0])
    emails = [(e["value"], r[2], r[1]) for r in rows for e in (r[1].get("emails") or [])]
    with_email = sum(1 for r in rows if r[1].get("emails")); with_phone = sum(1 for r in rows if r[1].get("phones"))
    with_li = sum(1 for r in rows if r[1].get("linkedin"))
    domain_match = sum(1 for r in rows if r[2] and any(dom(r[2]) and e["value"].lower().endswith("@" + dom(r[2])) for e in (r[1].get("emails") or [])))
    with_site = sum(1 for r in rows if r[1].get("emails") and r[2])
    generic = sum(1 for e, _, _ in emails if GENERIC.search(e))
    name_match = sum(1 for r in rows if r[1].get("name") and r[3] and r[1]["name"].split()[-1].lower() == r[3].split()[-1].lower())
    likely = [r[1].get("likelihood") for r in rows if r[1].get("likelihood")]
    print(f"lookups saved: {n}; matched a person: {found}")
    print(f"  with a work email: {with_email}; with a phone: {with_phone}; with LinkedIn: {with_li}")
    print(f"  email on the company's own website domain: {domain_match} of {with_site} (that have both an email and a known website)")
    print(f"  emails on Gmail/Yahoo-type domains: {generic} of {len(emails)}")
    print(f"  PDL's person surname = our owner's surname: {name_match} of {found}")
    if likely:
        print(f"  PDL match confidence (1-10): average {sum(likely) / len(likely):.1f}, lowest {min(likely)}")
