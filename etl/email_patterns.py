"""Owners' work emails, predicted from each company's own email format, every night.

    DATABASE_URL=... python etl/email_patterns.py --state OK

A company that publishes "jsmith@acme.com" for John Smith (on its website, a filing or its registration) shows
its format: first initial + last name. With that format and the owner's name we predict the owner's address
(Sam Minick -> sminick@minickmaterials.com). Rules:
  - only the company's own domain (its website's), never free-mail or someone else's domain;
  - only from evidence: a published address that matches a real person's name we hold for the company (from its
    team page, filings, searches or the owner), never a blind guess; the format the most people match wins;
  - an owner whose own address is published needs no prediction (the site already marks it as theirs);
  - not on a domain many listings share (a chain's or franchisor's site);
  - nothing is sent to mail servers to test a guess.
Every night it recomputes from everything collected so far, so it grows as the website reader and the other
sources find more names and addresses. Results go to predicted_emails, shown with the business's contact info
(sign-in required, labelled as predicted). The log has counts only (it is public).
"""
import argparse
import re
from collections import defaultdict

import psycopg

from load import database_url

FREE_MAIL = re.compile(r"(gmail|yahoo|hotmail|outlook|aol|icloud|msn|live|cox|sbcglobal|att|comcast|me|protonmail)\.", re.I)
MAX_LISTINGS_PER_DOMAIN = 5
SUFFIX = {"jr", "sr", "ii", "iii", "iv", "md", "dds", "cpa", "pe", "esq", "phd"}
TITLES = {"mr", "mrs", "ms", "dr"}
FORMATS = {
    "first.last": lambda f, l: f"{f}.{l}", "firstlast": lambda f, l: f + l, "flast": lambda f, l: f[0] + l,
    "f.last": lambda f, l: f"{f[0]}.{l}", "first_last": lambda f, l: f"{f}_{l}", "first-last": lambda f, l: f"{f}-{l}",
    "firstl": lambda f, l: f + l[0], "lastf": lambda f, l: l + f[0], "last.first": lambda f, l: f"{l}.{f}",
    "first": lambda f, l: f, "last": lambda f, l: l,
}


def name_parts(full):
    """('sam', 'minick') from 'Sam J. Minick Jr.', or None."""
    words = [re.sub(r"[^a-z]", "", w) for w in str(full or "").lower().replace(",", " ").split()]
    words = [w for w in words if w and w not in SUFFIX and w not in TITLES]
    if len(words) < 2 or len(words[0]) < 2 or len(words[-1]) < 2:
        return None
    return words[0], words[-1]


def domain_of(url):
    d = re.sub(r"^https?://", "", str(url or "").lower()).split("/")[0].split(":")[0]
    return d[4:] if d.startswith("www.") else d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    state = ap.parse_args().state.upper()
    with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
        cur.execute("""
            select b.biz_key, b.website, b.owner_name, to_jsonb(b) ->> 'site_email',
                   (select jsonb_object_agg(s.source, s.data) from business_sources s where s.biz_key = b.biz_key
                      and s.source in ('website_profile', 'leadership_lookup', 'people_search', 'irs990_people', 'form5500_people', 'fmcsa'))
            from businesses b
            where b.state = %s and coalesce(b.website, '') <> '' and not b.is_individual""", (state,))
        rows = cur.fetchall()
        # Everything per domain: several listings can share one company domain.
        emails, people, owners, listings = defaultdict(set), defaultdict(set), [], defaultdict(int)
        for biz_key, website, owner, site_email, src in rows:
            d = domain_of(website)
            if not d or "." not in d:
                continue
            listings[d] += 1
            src = src or {}
            found = [e.strip().lower() for e in str(site_email or "").split(";") if e.strip()]
            if (src.get("fmcsa") or {}).get("email"):
                found.append(str(src["fmcsa"]["email"]).lower())
            for e in found:
                if e.endswith("@" + d) and not FREE_MAIL.search(e):
                    emails[d].add(e.split("@")[0])
            names = [owner] if owner else []
            for key, field in (("website_profile", "team"), ("leadership_lookup", "people"), ("people_search", "people"), ("irs990_people", "officers")):
                names += [p.get("name") for p in (src.get(key) or {}).get(field) or [] if isinstance(p, dict)]
            signer = (src.get("form5500_people") or {}).get("signer") or {}
            if signer.get("name"):
                names.append(signer["name"])
            for n in names:
                parts = name_parts(n)
                if parts:
                    people[d].add(parts)
            if owner:
                owners.append((biz_key, d, owner))

        # Each domain's format: the one the most different people's published addresses match.
        formats = {}
        for d, locals_ in emails.items():
            votes = defaultdict(set)
            for f, l in people.get(d, ()):
                for fmt, make in FORMATS.items():
                    if make(f, l) in locals_:
                        votes[fmt].add((f, l))
            if votes:
                # Prefer more evidence; on a tie, the more specific format (first.last before first).
                order = list(FORMATS)
                fmt = max(votes, key=lambda k: (len(votes[k]), -order.index(k)))
                formats[d] = (fmt, len(votes[fmt]))

        out, published = [], 0
        for biz_key, d, owner in owners:
            parts = name_parts(owner)
            # A domain many listings share is a chain's or a franchisor's (an agent on statefarm.com): no predictions.
            if not parts or d not in formats or listings[d] > MAX_LISTINGS_PER_DOMAIN:
                continue
            fmt, evidence = formats[d]
            if any(make(*parts) in emails[d] for make in FORMATS.values()):
                published += 1   # the owner's own address is published: the site already shows it as theirs
                continue
            out.append((biz_key, f"{FORMATS[fmt](*parts)}@{d}", fmt, evidence))

        cur.execute("""create table if not exists predicted_emails (
            biz_key text primary key, email text not null, pattern text not null, evidence int not null,
            updated_at timestamptz not null default now())""")
        cur.execute("delete from predicted_emails")
        cur.executemany("insert into predicted_emails (biz_key, email, pattern, evidence) values (%s, %s, %s, %s)", out)
        conn.commit()
        common = defaultdict(int)
        for _, _, fmt, _ in out:
            common[fmt] += 1
        print(f"email_patterns: {len(rows):,} businesses with a website; email format known for {len(formats):,} company domains; "
              f"owners' own address already published for {published:,}; predicted {len(out):,} owners' emails "
              f"({', '.join(f'{k} {v:,}' for k, v in sorted(common.items(), key=lambda kv: -kv[1])[:5])})", flush=True)


if __name__ == "__main__":
    main()
