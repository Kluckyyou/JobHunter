# Repo Job Search Layout

## Canonical Search Files

- `job_search/preferences/job_search_preferences.json`
  - Primary saved-search config for LinkedIn job discovery in this repo.
- `job_search/exports/*.csv`
  - Exported job lists for downstream review or application.
- `job_search/exports/*.json`
  - Structured export payloads with metadata such as page counts and scrape timestamps.

## Script Entry Points

- `scripts/update_linkedin_jobs_from_preferences.ps1`
  - Main entry point. Read preferences, generate the LinkedIn search URL, and export CSV/JSON into `job_search/`.
- `scripts/export_linkedin_jobs.ps1`
  - Lower-level export entry point when a direct LinkedIn search URL is already known.
- `scripts/linkedin_scrape_jobs.js`
  - Browser-side scraper used by the PowerShell entry points.

## Current Preference Fields

- `keywords`
- `location`
- `posted_within_days`
- `experience_levels`
- `sort_by`
- `easy_apply_only`
- `max_pages`
- `session_name`
- `output_prefix`
- `search_url_override`
- `raw_query_params`

## Default Session

Use the persistent Playwright session named `linkedin` unless the preference file specifies another session name.
