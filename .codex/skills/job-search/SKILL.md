---
name: job-search
description: Search for jobs on LinkedIn using the repo's saved preferences, refresh CSV/JSON search records, adjust search filters such as keywords, location, posted window, Easy Apply, and max_pages, shortlist jobs against the user's local profile and job descriptions, and keep all search artifacts organized under the repo's job_search folder. Use when the user asks to update job lists, rerun a LinkedIn search, change job-search targeting, inspect existing search records, rank or shortlist jobs, or organize job-search outputs before later applying to jobs.
---

# Job Search

Read [references/repo-job-search-layout.md](references/repo-job-search-layout.md) first.

Use the `playwright-cli` skill for headed persistent LinkedIn sessions. Reuse the existing `linkedin` session when possible so login state survives.

## Default Workflow

1. Read `job_search/preferences/job_search_preferences.json`.
2. If the user gives a new search intent in plain language, map it into the preference fields before running anything.
3. Run `scripts/update_linkedin_jobs_from_preferences.ps1 -PreviewOnly` when you need to verify the generated URL, output paths, or max pages without scraping.
4. Run `scripts/update_linkedin_jobs_from_preferences.ps1` to refresh the exported LinkedIn records.
5. Keep generated search CSV and JSON files inside `job_search/exports/`.

## Shortlist Workflow

Use this when the user asks which jobs are most worth applying to.

1. Prefer a refreshed export with descriptions. If descriptions are missing or thin, refresh the search without `-SkipDescriptions`.
2. Run `scripts/shortlist_jobs_from_preferences.ps1 -PreviewOnly` to confirm the source export and output paths.
3. Run `scripts/shortlist_jobs_from_preferences.ps1` to create the default top 15 shortlist.
4. If the user asks for a specific shortlist size, pass `-Top <count>`; for example, use `-Top 8` for eight jobs or `-Top 25` for twenty-five jobs.
5. Review `job_search/shortlists/*_shortlist.csv` first for quick triage, then use the JSON for detailed score breakdowns.

The shortlist script reads `profiles/personal_profile.json` and, when present, `application_profile/linkedin_application_profile.json`. It ranks jobs with a transparent heuristic:
- profile-term and skill overlap with title/description, weighted as the main signal
- target-role fit
- entry/junior level fit
- Canada/remote location fit as a small tie-breaker because search preferences usually pre-filter location
- hiring signals such as Easy Apply, early applicant, verified posting, and recent posting date as small tie-breakers
- description quality
- penalties for senior roles, high years requirements, clearance/citizenship constraints, possible sponsorship mismatch, and missing descriptions

Default score weights are `skillMatch=50`, `targetRole=20`, `levelFit=15`, `locationFit=5`, `hiringSignals=5`, and `descriptionQuality=5`. Keep the ranking centered on resume/job-description fit unless the user explicitly asks for a location-first or application-speed-first shortlist.

Do not commit generated shortlist outputs unless the user explicitly asks; they may reveal private job-search strategy.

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

Treat `job_search/shortlists/*.csv` and `job_search/shortlists/*.json` as private ranking artifacts derived from the profile and search records.

When the user asks to apply to jobs from these results, switch to the `job-apply` skill and pass it the chosen CSV or URL list from `job_search/exports/`.

## Validation

After a refresh:
- confirm the CSV and JSON paths
- report the total jobs and page count
- spot-check a few rows if the scraper changed or the run looks suspicious

After a shortlist:
- report the shortlist CSV/JSON paths
- report source job count and shortlisted count
- summarize the top few roles with score, company, and the main reason they ranked highly

If LinkedIn changes its DOM or blocks the session, debug the repo scripts instead of bypassing the preference-driven flow.
