# Google Ads: SeeBITDA Search (US), $20 a day

The campaign is in `seebitda-search.csv` (rebuild it with `python3 tools/ads_campaign.py`). It imports **paused**, so
nothing is spent until you turn it on.

**What's in it**
- Google Search only (no Display, no search partners), United States, English.
- 4 ad groups, each landing on the page that answers the search:

| Ad group | Searches like | Lands on |
|---|---|---|
| Value my business | "what is my business worth", "business valuation calculator" | /value-my-business |
| Off-market deal sourcing | "off market businesses for sale", "acquisition targets", "search fund deal sourcing" | /likely-to-sell |
| Private company revenue | "private company revenue lookup", "find owner of a business" | / |
| EBITDA multiples | "ebitda multiples by industry" | /ebitda-multiples |

- 40 keywords as phrase and exact match (80 rows), 32 negative keywords (jobs, stock prices, loans, BizBuySell, real estate…).
- One responsive search ad per group; every headline and description is within Google's limits.

## Your steps (about 15 minutes)

1. **Account:** go to ads.google.com and sign in. If it pushes "Smart campaign", choose *Switch to Expert Mode*, then
   *Create an account without a campaign*. Add billing (Billing → Settings).
2. **Conversions:** Goals → Conversions → *New conversion action* → Website → enter www.seebitda.com → *Add a conversion
   action manually*. Make three: **Sign-up** (category Sign-up, value none, count One), **Pro purchase** (Purchase, value
   99 USD, count Every), **Business claim** (Submit lead form, count One). For each, choose *Use Google tag* →
   *Install the tag yourself*, and copy:
   - the **tag ID**, `AW-` followed by digits (the same for all three), and
   - the **conversion label**, the part after the `/` in `send_to: 'AW-123/AbC-xyz'`.
3. **Vercel:** Project → Settings → Environment Variables (Production), add:
   - `NEXT_PUBLIC_GADS_ID` = the AW- tag ID
   - `NEXT_PUBLIC_GADS_SIGNUP_LABEL`, `NEXT_PUBLIC_GADS_PRO_LABEL`, `NEXT_PUBLIC_GADS_CLAIM_LABEL` = the three labels

   Then Deployments → latest → *Redeploy* (these are read at build time). Tell me and I'll check the tag is live.
4. **Import the campaign:** easiest is Google Ads Editor (free desktop app): download your account, then
   *Account → Import → From file* → `seebitda-search.csv` → review → *Post*. Without Editor: in Google Ads, Tools →
   Bulk actions → Uploads → upload the CSV.
5. **Before turning it on:** open the campaign → Settings → Bidding → *Set a maximum cost per click bid limit* = **$2.00**.
   Check Networks has only Google Search. Then set the campaign to Enabled.

## After launch
- Days 1–7: I'll read the search terms report with you (send a screenshot or export) and add negatives for wasted clicks.
- At 30+ conversions, switch bidding to *Maximize conversions* (Sign-up and Pro as primary goals).
- $20 a day at roughly $1–2 a click is about 10–20 visitors a day, 300–600 a month.
