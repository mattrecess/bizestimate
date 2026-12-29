# Daily Search Console monitoring

`.github/workflows/search-console.yml` runs `tools/gsc_monitor.py` every day at 13:23 UTC. It checks:
- clicks and impressions for the latest day against the previous 4 weeks (alert under half the median);
- each sitemap's errors and when Google last read it (alert at any error, or not read in 10 days);
- whether 5 sample pages are indexed (alert if none are).

A problem fails the run, and GitHub emails the repository owner. The log (totals only) is on the `gsc-logs` branch.

## One-time setup (about 10 minutes)

1. **Google Cloud project:** console.cloud.google.com → project picker → **New project**, name `seebitda-monitoring` → Create.
2. **Turn on the API:** APIs & Services → Library → search **Google Search Console API** → Enable.
3. **Service account:** IAM & Admin → Service Accounts → **Create service account**, name `search-console-reader` →
   Create and continue → skip the role → Done. Copy its email (…@seebitda-monitoring.iam.gserviceaccount.com).
4. **Key:** open the service account → Keys → Add key → Create new key → **JSON** → a file downloads.
   (If your organization blocks keys, use a personal Google account for the project.)
5. **Give it access in Search Console:** search.google.com/search-console → your property → Settings → Users and
   permissions → **Add user** → paste the service account email → permission **Restricted** → Add.
6. **GitHub secret:** github.com/mattrecess/bizestimate → Settings → Secrets and variables → Actions →
   **New repository secret**, name `GSC_SERVICE_ACCOUNT_JSON`, value: open the downloaded JSON file in a text
   editor and paste all of it. Then delete the file from your computer.
7. **Emails:** github.com/settings/notifications → Actions → tick **Email** and "Only notify for failed workflows".

Then run it once: Actions → Search Console check → Run workflow.
