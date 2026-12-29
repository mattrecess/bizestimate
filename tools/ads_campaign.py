"""Build the Google Ads search campaign as a Google Ads Editor CSV (docs/ads/seebitda-search.csv). Checks ad text limits."""
import csv
import os

CAMPAIGN = "SeeBITDA Search - US"
BUDGET = 20
SITE = "https://www.seebitda.com"
UTM = "?utm_source=google&utm_medium=cpc&utm_campaign=search-us&utm_content={g}"

GROUPS = [
    dict(name="Value my business", url="/value-my-business", cpc=1.50, path=("valuation", "free"),
         kw=["what is my business worth", "how much is my business worth", "business valuation calculator",
             "small business valuation calculator", "value my business", "business worth calculator",
             "how to value a small business", "ebitda valuation calculator", "business valuation estimate",
             "what is my company worth"],
         h=["What's My Business Worth?", "Free Business Valuation", "Value Your Business in 1 Min", "Industry Sale Multiples",
            "No Sign-Up Needed", "Based on What Buyers Pay", "EBITDA x Industry Multiple", "See What Buyers Would Pay",
            "Free Valuation Calculator", "Instant Value Range"],
         d=["Enter revenue and EBITDA. Get a value range from what buyers pay in your industry.",
            "Free, instant estimate range, using median sale multiples for your industry and size.",
            "Built from public records on 5 million US private companies. No sign-up to see your range.",
            "Planning to sell someday? Know your number first, then see what drives it up."]),
    dict(name="Off-market deal sourcing", url="/likely-to-sell", cpc=2.00, path=("off-market", "targets"),
         kw=["off market businesses for sale", "off market business deals", "acquisition targets", "find acquisition targets",
             "search fund deal sourcing", "deal sourcing software", "businesses likely to sell", "find businesses to buy",
             "proprietary deal flow", "small business acquisition targets", "baby boomer business owners retiring",
             "how to find off market businesses"],
         h=["Find Off-Market Businesses", "Owners Likely to Sell Soon", "Acquisition Targets by Area", "Search by Industry & City",
            "Revenue & EBITDA Estimates", "Founder-Led, No Successor", "5M US Private Companies", "Deal Sourcing for Searchers",
            "See Owner Names", "Start Free"],
         d=["Private companies with sale signals: decades old, founder in charge, no successor.",
            "Filter by industry, city and size. Estimated revenue, EBITDA and value on each.",
            "Built for search funds, independent sponsors and buyers. Free to browse; Pro is $99/month.",
            "Find businesses before they list with a broker. Records on 5M private companies."]),
    dict(name="Private company revenue", url="/", cpc=1.25, path=("private", "companies"),
         kw=["private company revenue", "private company revenue lookup", "how to find revenue of a private company",
             "private company financials", "private company database", "small business database",
             "find owner of a business", "who owns a business lookup", "company revenue estimate",
             "private company valuation", "look up a company's revenue"],
         h=["Private Company Revenue", "Revenue, EBITDA & Value", "Find Who Owns a Business", "5M US Private Companies",
            "Estimates From Public Records", "Search Any Business Free", "Map Every Company Nearby", "Owners, Banks & Founding Year",
            "Free to Search", "See What It's Worth"],
         d=["Estimated revenue, EBITDA and value for 5M US private companies, owners where known.",
            "Search by name or browse the map. Built from PPP loans, 5500 filings and state records.",
            "Free to search. Pro adds full tables and owner contacts for $99/month. Cancel anytime.",
            "See each company's estimate range, the records behind it and similar businesses nearby."]),
    dict(name="EBITDA multiples", url="/ebitda-multiples", cpc=1.00, path=("ebitda", "multiples"),
         kw=["ebitda multiples by industry", "small business ebitda multiples", "ebitda multiple by industry 2026",
             "private company valuation multiples", "what multiple do businesses sell for", "average ebitda multiple",
             "business sale multiples by industry"],
         h=["EBITDA Multiples by Industry", "2026 Private Company Multiples", "What Businesses Sell For", "Medians by Industry & Size",
            "Free Multiples Table", "Small Business Sale Multiples", "Value a Business in Minutes"],
         d=["Median EBITDA multiples for private businesses by industry and size, updated for 2026.",
            "See what buyers pay for companies like yours, then value your own for free.",
            "Free table, updated for 2026. Compare industries and see how size moves the multiple."]),
]

NEGATIVES = ["job", "jobs", "career", "careers", "salary", "internship", "hiring", "course", "class", "certification",
             "pdf", "definition", "meaning", "stock", "stocks", "share price", "nasdaq", "nyse", "ticker", "login",
             "loan", "loans", "craigslist", "bizbuysell", "franchise", "zillow", "real estate", "house", "home value",
             "car", "excel template", "dcf"]

# Searches for business listings (BizBuySell/LoopNet territory): we have no listings, so these clicks don't convert.
NEG_EXACT = ["business for sale", "businesses for sale", "buy business", "buy a business", "business for sale near me",
             "businesses for sale near me", "buy business near me"]
NEG_PHRASE = ["near me", "by owner", "in usa", "listings", "loopnet"]

def check():
    for g in GROUPS:
        assert 3 <= len(g["h"]) <= 15 and 2 <= len(g["d"]) <= 4, g["name"]
        for t in g["h"]:
            assert len(t) <= 30, (g["name"], t, len(t))
        for t in g["d"]:
            assert len(t) <= 90, (g["name"], t, len(t))
        for p in g["path"]:
            assert len(p) <= 15, p

def main():
    check()
    out = os.path.join(os.path.dirname(__file__), "..", "docs", "ads", "seebitda-search.csv")
    cols = (["Campaign", "Campaign Type", "Networks", "Budget", "Budget type", "Bid Strategy Type", "Campaign Status",
             "Location", "Language", "Ad Group", "Max CPC", "Ad Group Status", "Keyword", "Criterion Type", "Ad type",
             "Final URL", "Path 1", "Path 2"] + [f"Headline {i}" for i in range(1, 16)] + [f"Description {i}" for i in range(1, 5)])
    rows = [dict(Campaign=CAMPAIGN, **{"Campaign Type": "Search", "Networks": "Google search", "Budget": BUDGET,
                 "Budget type": "Daily", "Bid Strategy Type": "Maximize clicks", "Campaign Status": "Paused",
                 "Language": "en"})]
    rows.append({"Campaign": CAMPAIGN, "Location": "United States"})
    for g in GROUPS:
        rows.append({"Campaign": CAMPAIGN, "Ad Group": g["name"], "Max CPC": f"{g['cpc']:.2f}", "Ad Group Status": "Enabled"})
        for k in g["kw"]:
            rows.append({"Campaign": CAMPAIGN, "Ad Group": g["name"], "Keyword": k, "Criterion Type": "Phrase"})
            rows.append({"Campaign": CAMPAIGN, "Ad Group": g["name"], "Keyword": k, "Criterion Type": "Exact"})
        ad = {"Campaign": CAMPAIGN, "Ad Group": g["name"], "Ad type": "Responsive search ad",
              "Final URL": SITE + g["url"] + UTM.format(g=g["name"].lower().replace(" ", "-")),
              "Path 1": g["path"][0], "Path 2": g["path"][1]}
        ad.update({f"Headline {i + 1}": t for i, t in enumerate(g["h"])})
        ad.update({f"Description {i + 1}": t for i, t in enumerate(g["d"])})
        rows.append(ad)
    for n in NEGATIVES:
        rows.append({"Campaign": CAMPAIGN, "Keyword": n, "Criterion Type": "Campaign Negative Broad"})
    with open(out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    print(f"{out}: {len(GROUPS)} ad groups, {sum(len(g['kw']) for g in GROUPS) * 2} keywords, {len(NEGATIVES)} negatives")

def addon(campaign="Campaign #1"):
    """Rows that add the other ad groups and negatives to a campaign made in Google's guided setup (no campaign settings)."""
    check()
    out = os.path.join(os.path.dirname(__file__), "..", "docs", "ads", "seebitda-add-to-campaign-1.csv")
    cols = (["Campaign", "Ad Group", "Max CPC", "Ad Group Status", "Keyword", "Criterion Type", "Ad type", "Final URL", "Path 1",
             "Path 2"] + [f"Headline {i}" for i in range(1, 16)] + [f"Description {i}" for i in range(1, 5)])
    rows = []
    for g in [g for g in GROUPS if g["name"] != "Off-market deal sourcing"]:   # that one was made in the guided setup
        rows.append({"Campaign": campaign, "Ad Group": g["name"], "Max CPC": f"{g['cpc']:.2f}", "Ad Group Status": "Enabled"})
        for k in g["kw"]:
            for m in ("Phrase", "Exact"):
                rows.append({"Campaign": campaign, "Ad Group": g["name"], "Keyword": k, "Criterion Type": m})
        ad = {"Campaign": campaign, "Ad Group": g["name"], "Ad type": "Responsive search ad",
              "Final URL": SITE + g["url"] + UTM.format(g=g["name"].lower().replace(" ", "-")), "Path 1": g["path"][0], "Path 2": g["path"][1]}
        ad.update({f"Headline {i + 1}": t for i, t in enumerate(g["h"])})
        ad.update({f"Description {i + 1}": t for i, t in enumerate(g["d"])})
        rows.append(ad)
    for n in NEGATIVES:
        rows.append({"Campaign": campaign, "Keyword": n, "Criterion Type": "Campaign Negative Broad"})
    for n in NEG_EXACT:
        rows.append({"Campaign": campaign, "Keyword": n, "Criterion Type": "Campaign Negative Exact"})
    for n in NEG_PHRASE:
        rows.append({"Campaign": campaign, "Keyword": n, "Criterion Type": "Campaign Negative Phrase"})
    with open(out, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(rows)
    print(f"{out}: {len(rows)} rows")

if __name__ == "__main__":
    main()
    addon()
