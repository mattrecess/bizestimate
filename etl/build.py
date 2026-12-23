"""Turn filtered PPP loans into deduplicated businesses with revenue/EBITDA estimates.

    python etl/build.py --state OK

Reads data/ppp_<state>.csv, writes data/businesses.csv and data/loans.csv.

Method
------
Primary: revenue = reported jobs x the industry's revenue per employee; EBITDA = revenue x
the industry margin. The payroll method below is kept as a cross-check, and used when a
business reported no jobs.

A first-draw PPP loan was 2.5x average monthly 2019 payroll (3.5x for second
draws in NAICS 72), so annual payroll ~= loan / multiplier * 12. Revenue is
payroll / the industry's payroll-to-revenue ratio, EBITDA is revenue x the
industry margin. Sole proprietors and the self-employed were sized on owner
net profit instead, so for them the annualized amount is treated as owner
earnings (~EBITDA) and revenue is backed out from an assumed net margin.
"""
import argparse
import csv
import os
import re
from collections import defaultdict
from datetime import datetime

from benchmarks import load_benchmarks, lookup, correct_naics
from adjust import Adjust
from margins import Margins
from size_factors import SizeFactors
from matching import name_score, name_tokens, parse_address

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, "..", "data")

INDIVIDUAL_TYPES = {"sole proprietorship", "self-employed individuals", "independent contractors"}
SOLE_PROP_NET_MARGIN = 0.30          # owner earnings / revenue for one-person businesses
PAYROLL_RANGE = (0.75, 1.35)         # payroll excludes comp over $100k/yr, so skew high
OWNER_RANGE = (0.6, 1.6)
EMPLOYEE_RANGE = (0.7, 1.4)          # reported jobs are a point-in-time headcount
# Headcount and payroll each miss in their own way (a headcount mixes part-timers in; PPP payroll
# leaves out pay over $100k), so where the two agree to within BLEND_WITHIN of each other the estimate
# is their weighted geometric mean; further apart, one of them is likely wrong and the headcount wins.
PAYROLL_WEIGHT = 0.5
BLEND_WITHIN = 3.0
BLEND_RANGE = (0.75, 1.3)
SUFFIXES = re.compile(r"\b(LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|PLLC|PC|LP|LLP|DBA)\b")


def norm_name(name):
    n = re.sub(r"[^A-Z0-9 ]", " ", name.upper())
    n = SUFFIXES.sub(" ", n)
    return re.sub(r"\s+", " ", n).strip()


def num(v):
    try:
        return float(str(v).replace(",", "")) if v not in (None, "") else None
    except ValueError:
        return None


def date(v):
    for fmt in ("%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(v.strip(), fmt).date().isoformat()
        except (ValueError, AttributeError):
            pass
    return None


def estimate(loan_amount, draw, naics, jobs, business_type, bench, margins, adjust, sizes=None):
    multiplier = 3.5 if draw == "second" and (naics or "").startswith("72") else 2.5
    annual = loan_amount / multiplier * 12
    individual = (business_type or "").strip().lower() in INDIVIDUAL_TYPES
    owner_only = individual and (jobs or 0) <= 1
    # Up to date: the loan's 2019 payroll and the benchmark year's dollars in today's prices, and
    # the 2020 workforce grown by the industry's Oklahoma job growth since.
    growth = adjust.growth(naics)
    pay_factor = adjust.inflation(2019) * growth
    emp_factor = adjust.inflation(bench.get("year")) * growth

    # Payroll method: one-person businesses were sized on owner earnings, everyone else on payroll.
    if owner_only:
        payroll_revenue = annual / SOLE_PROP_NET_MARGIN * adjust.inflation(2019)
        payroll_ebitda = annual * adjust.inflation(2019)
    else:
        # Payroll's share of revenue for a company of this size (small firms spend more of it on pay).
        share = sizes.payroll_share(naics, jobs, bench["payroll_to_revenue"]) if sizes and jobs else bench["payroll_to_revenue"]
        payroll_revenue = annual / share * pay_factor
        payroll_ebitda = payroll_revenue * margins.margin(naics, payroll_revenue)
    est = {
        "est_payroll": None if owner_only else round(annual),
        "est_revenue_by_payroll": round(payroll_revenue),
        "est_revenue_by_employees": None,
    }

    # Primary method: reported employees x revenue per employee for companies of that size in the
    # industry (size_factors.py).
    if jobs and jobs > 0 and bench.get("revenue_per_employee"):
        rpe = sizes.rpe(naics, jobs, bench["revenue_per_employee"]) if sizes else bench["revenue_per_employee"]
        by_employees = jobs * rpe * emp_factor
        ratio = payroll_revenue / by_employees
        if 1 / BLEND_WITHIN <= ratio <= BLEND_WITHIN:
            revenue = by_employees * ratio ** PAYROLL_WEIGHT
            lo, hi = BLEND_RANGE
            method = "blend"
        else:
            revenue = by_employees
            lo, hi = EMPLOYEE_RANGE
            method = "employees"
        ebitda = revenue * margins.margin(naics, revenue)   # industry margin, adjusted for size
        # When the two methods disagree by more than 2x, flag the estimate as shaky.
        agree = 0.5 <= ratio <= 2
        est.update(est_revenue_by_employees=round(by_employees), est_method=method,
                   est_confidence="medium" if agree else "low")
    else:
        revenue, ebitda = payroll_revenue, payroll_ebitda
        lo, hi = OWNER_RANGE if owner_only else PAYROLL_RANGE
        est.update(est_method="owner_earnings" if owner_only else "payroll", est_confidence="low")
    est.update(
        est_revenue_low=round(revenue * lo), est_revenue_mid=round(revenue),
        est_revenue_high=round(revenue * hi), est_ebitda_low=round(ebitda * lo),
        est_ebitda_mid=round(ebitda), est_ebitda_high=round(ebitda * hi),
        # Recorded only when it came from IRS data, so the site never credits the IRS for a default.
        est_ebitda_margin=round(ebitda / revenue, 4) if revenue and margins.data and not owner_only else None,
        est_inflation=adjust.inflation(bench.get("year") if est["est_method"] in ("employees", "blend") else 2019),
        est_growth=1.0 if owner_only else growth,
    )
    return est


BUSINESS_COLS = [
    "biz_key", "name", "address", "city", "state", "zip", "county", "naics", "naics_recorded", "industry",
    "business_type", "is_individual", "is_nonprofit", "jobs_reported", "est_payroll",
    "est_revenue_low", "est_revenue_mid", "est_revenue_high", "est_ebitda_low",
    "est_ebitda_mid", "est_ebitda_high", "est_revenue_by_employees", "est_revenue_by_payroll", "est_method",
    "est_confidence", "total_ppp_amount", "est_ebitda_margin", "est_inflation", "est_growth",
]
LOAN_COLS = ["loan_number", "biz_key", "draw", "date_approved", "amount", "payroll_proceed",
             "forgiveness_amount", "loan_status", "lender", "jobs_reported"]


def merge_duplicates(loans_by_biz):
    """Merge businesses filed under slightly different names at the same street address and ZIP
    ("RED DIRT PAINTERS, CO" / "RED DIRT PAINTERS CO. DBA CERTAPRO PAINTERS"), and the same name
    in the same city under different ZIPs."""
    by_address = defaultdict(list)
    for key, loans in loans_by_biz.items():
        row = loans[0]["_row"]
        parsed = parse_address(row.get("BorrowerAddress"))
        if parsed:
            by_address[(parsed, key.rsplit("|", 1)[1])].append(key)
    merged = 0
    for keys in by_address.values():
        if len(keys) < 2:
            continue
        # Keep the key with the most loans (ties: shortest name), fold similar names into it.
        keys.sort(key=lambda k: (-len(loans_by_biz[k]), len(k)))
        kept = []
        for k in keys:
            tokens = name_tokens(k.rsplit("|", 1)[0])
            into = next((t for t in kept if name_score(tokens, name_tokens(t.rsplit("|", 1)[0])) >= 1), None)
            if into is None:
                kept.append(k)
                continue
            for loan in loans_by_biz.pop(k):
                loan["biz_key"] = into
                loans_by_biz[into].append(loan)
            merged += 1

    # Same legal name in the same city, filed under different ZIPs (e.g. a home office and a
    # storefront): one business.
    by_city = defaultdict(list)
    for key, loans in loans_by_biz.items():
        city = (loans[0]["_row"].get("BorrowerCity") or "").strip().upper()
        if city:
            by_city[(key.rsplit("|", 1)[0], city)].append(key)
    for keys in by_city.values():
        if len(keys) < 2:
            continue
        keys.sort(key=lambda k: (-len(loans_by_biz[k]), -max(l["amount"] for l in loans_by_biz[k])))
        for k in keys[1:]:
            for loan in loans_by_biz.pop(k):
                loan["biz_key"] = keys[0]
                loans_by_biz[keys[0]].append(loan)
            merged += 1
    print(f"Merged {merged:,} duplicate listings", flush=True)
    return loans_by_biz


def naics_overrides():
    """Corrected industry codes by business ({biz_key: naics}) from /admin/naics; none without a database."""
    url = (os.environ.get("DATABASE_URL") or "").strip().strip('"').strip("'")
    if not url:
        return {}
    url = re.sub(r"^(\w+://[^:/@]+:)\[(.*)\](@.*)$", r"\1\2\3", url)
    try:
        import psycopg
        with psycopg.connect(url, connect_timeout=30) as conn, conn.cursor() as cur:
            cur.execute("select biz_key, naics from naics_overrides")
            return dict(cur.fetchall())
    except Exception as e:   # table not created yet, or the database is unreachable: use the filed codes
        print(f"NAICS corrections unavailable ({e.__class__.__name__}); using filed codes", flush=True)
        return {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default="OK")
    args = ap.parse_args()
    src = os.path.join(DATA_DIR, f"ppp_{args.state.lower()}.csv")
    bench_all = load_benchmarks()
    margins = Margins()
    adjust = Adjust(args.state)
    sizes = SizeFactors()
    fixes = naics_overrides()
    if fixes:
        print(f"NAICS corrections: {len(fixes):,}", flush=True)

    loans_by_biz = defaultdict(list)
    with open(src, newline="") as f:
        for r in csv.DictReader(f):
            name = (r.get("BorrowerName") or "").strip()
            zip5 = (r.get("BorrowerZip") or "").strip()[:5]
            amount = num(r.get("CurrentApprovalAmount")) or num(r.get("InitialApprovalAmount"))
            if not name or not amount or amount <= 0:
                continue
            key = f"{norm_name(name)}|{zip5}"
            loans_by_biz[key].append({
                "loan_number": r.get("LoanNumber", "").strip(),
                "biz_key": key,
                "draw": "second" if (r.get("ProcessingMethod") or "").strip().upper() == "PPS" else "first",
                "date_approved": date(r.get("DateApproved")),
                "amount": amount,
                "payroll_proceed": num(r.get("PAYROLL_PROCEED")),
                "forgiveness_amount": num(r.get("ForgivenessAmount")),
                "loan_status": (r.get("LoanStatus") or "").strip(),
                "lender": (r.get("OriginatingLender") or r.get("ServicingLenderName") or "").strip(),
                "jobs_reported": int(num(r.get("JobsReported")) or 0) or None,
                "_row": r,
            })

    loans_by_biz = merge_duplicates(loans_by_biz)

    os.makedirs(DATA_DIR, exist_ok=True)
    with open(os.path.join(DATA_DIR, "businesses.csv"), "w", newline="") as bf, \
         open(os.path.join(DATA_DIR, "loans.csv"), "w", newline="") as lf:
        bw = csv.DictWriter(bf, fieldnames=BUSINESS_COLS)
        lw = csv.DictWriter(lf, fieldnames=LOAN_COLS, extrasaction="ignore")
        bw.writeheader()
        lw.writeheader()
        for key, loans in loans_by_biz.items():
            # First draws are sized on 2019 payroll; prefer the largest of those.
            primary = max(loans, key=lambda l: (l["draw"] == "first", l["amount"]))
            r = primary["_row"]
            recorded = (r.get("NAICSCode") or "").strip()
            # A correction from /admin/naics wins; the code the borrower filed is kept alongside.
            naics = fixes.get(key) or correct_naics(r.get("BorrowerName"), recorded)
            jobs = max((l["jobs_reported"] or 0) for l in loans) or None
            btype = (r.get("BusinessType") or "").strip()
            _, bench = lookup(bench_all, naics)
            est = estimate(primary["amount"], primary["draw"], naics, jobs, btype, bench, margins, adjust, sizes)
            bw.writerow({
                "biz_key": key,
                "name": r["BorrowerName"].strip(),
                "address": (r.get("BorrowerAddress") or "").strip(),
                "city": (r.get("BorrowerCity") or "").strip().title(),
                "state": (r.get("BorrowerState") or "").strip().upper(),
                "zip": (r.get("BorrowerZip") or "").strip()[:5],
                "county": (r.get("ProjectCountyName") or "").strip().title(),
                "naics": naics,
                "naics_recorded": recorded if recorded and recorded != naics else "",
                "industry": bench["label"],
                "business_type": btype,
                "is_individual": btype.lower() in INDIVIDUAL_TYPES,
                "is_nonprofit": (r.get("NonProfit") or "").strip().upper() == "Y"
                or "non-profit" in btype.lower(),
                "jobs_reported": jobs,
                "total_ppp_amount": round(sum(l["amount"] for l in loans), 2),
                **est,
            })
            for l in loans:
                if l["loan_number"]:
                    lw.writerow(l)
    print(f"Built {len(loans_by_biz):,} businesses from {src}")


if __name__ == "__main__":
    main()
