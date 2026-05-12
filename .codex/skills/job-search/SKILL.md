---
name: job-search
description: Search for jobs on LinkedIn using the repo's saved preferences, refresh CSV/JSON search records, adjust search filters such as keywords, location, posted window, Easy Apply, and max_pages, and keep all search artifacts organized under the repo's job_search folder. Use when the user asks to update job lists, rerun a LinkedIn search, change job-search targeting, inspect existing search records, or organize job-search outputs before later applying to jobs.
---

# Job Search

Read [references/repo-job-search-layout.md](references/repo-job-search-layout.md) first.

Use the `playwright-cli` skill for headed persistent LinkedIn sessions. Reuse the existing `linkedin` session when possible so login state survives.

## Default Workflow

1. Read `job_search/preferences/job_search_preferences.json`.
2. If the user gives a new search intent in plain language, map it into the preference fields before running anything.
3. Run `scripts/update_linkedin_jobs_from_preferences.ps1 -PreviewOnly` when you need to verify the generated URL, output paths, or max pages without scraping.
4. Run `scripts/update_linkedin_jobs_from_preferences.ps1` to refresh the exported LinkedIn records.
5. Keep generated CSV and JSON files inside `job_search/exports/`.

## Preference Handling

Edit only the fields needed for the request:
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

Prefer changing structured fields over hardcoding `search_url_override`. Use `search_url_override` only when the user already has a tuned LinkedIn search URL that should be preserved exactly.

## Output Discipline

Treat `job_search/preferences/job_search_preferences.json` as the canonical saved search config for this repo.

Treat `job_search/exports/*.csv` and `job_search/exports/*.json` as search records, not application records.

When the user asks to apply to jobs from these results, switch to the `job-apply` skill and pass it the chosen CSV or URL list from `job_search/exports/`.

## Validation

After a refresh:
- confirm the CSV and JSON paths
- report the total jobs and page count
- spot-check a few rows if the scraper changed or the run looks suspicious

If LinkedIn changes its DOM or blocks the session, debug the repo scripts instead of bypassing the preference-driven flow.
