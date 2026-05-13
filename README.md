# JobHunter

JobHunter is a local-first job search helper for LinkedIn. It can refresh a saved LinkedIn job search into CSV/JSON files, fetch job descriptions when available, and generate a private shortlist by comparing job descriptions against your local profile.

The project is designed so private data stays local. Credentials, profiles, scraped exports, shortlists, and application records are ignored by Git by default.

## What This Repo Does

- Build a LinkedIn search URL from `job_search/preferences/job_search_preferences.json`.
- Use a persistent headed browser session so LinkedIn login state can be reused.
- Export jobs to `job_search/exports/*.csv` and `job_search/exports/*.json`.
- Preserve existing job records by `jobId` so repeated refreshes update the same export files.
- Fetch job descriptions when possible.
- Generate ranked shortlists in `job_search/shortlists/` using profile/job-description fit as the main signal.

## Requirements

- Windows PowerShell.
- Node.js available as `node`.
- A working `playwright-cli` command.
  - The current PowerShell scripts expect `playwright-cli.cmd` at `%APPDATA%\npm\playwright-cli.cmd`.
  - Verify with:

```powershell
where.exe playwright-cli
Test-Path "$env:APPDATA\npm\playwright-cli.cmd"
```

No npm package install is required by this repo itself; the scripts use Node built-ins plus the external Playwright CLI.

## Repository Layout

```text
.codex/skills/
  job-search/                 Codex workflow for search and shortlist tasks
  job-apply/                  Codex workflow for application artifacts
  playwright-cli/             Browser automation reference

scripts/
  update_linkedin_jobs_from_preferences.ps1
  export_linkedin_jobs.ps1
  linkedin_scrape_jobs.js
  linkedin_login_if_needed.js
  get_linkedin_credentials_status.ps1
  shortlist_jobs_from_preferences.ps1
  shortlist_jobs.js
  convert_profile_pdfs_to_md.py

job_search/
  preferences/job_search_preferences.json
  exports/                    Generated search exports, ignored by Git
  shortlists/                 Generated ranked shortlists, ignored by Git

job_applications/
  cover_letters/              Private generated cover letters
  question_answers/           Private generated answers
  profile_md/                 Private markdown profile/resume copies
  submissions/                Private application evidence

.secrets/                     Private credentials, ignored by Git
profiles/                     Private applicant profile/resume files, ignored by Git
application_profile/          Private stable applicant facts, ignored by Git
```

## Private Files You Need To Create

These files are intentionally not committed. Create them locally before running real searches or shortlists.

### LinkedIn Credentials

Create `.secrets/linkedin.credentials.json`:

```json
{
  "email": "your-linkedin-email@example.com",
  "password": "your-linkedin-password"
}
```

You can also use `username` instead of `email`.

Check whether the file is present and complete:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\get_linkedin_credentials_status.ps1
```

If LinkedIn asks for captcha, OTP, or another manual challenge, complete it in the headed browser. The scripts do not guess or bypass account challenges.

### Applicant Profile

Create `profiles/personal_profile.json`. Keep it factual and reusable:

```json
{
  "preferred name": "Your Name",
  "email": "your-email@example.com",
  "phone": "+1 000 000 0000",
  "location": "Toronto, ON",
  "target_roles": [
    "AI Engineer",
    "Backend Engineer",
    "Software Engineer Intern"
  ],
  "work_authorization": "Authorized to work in Canada",
  "needs_sponsorship": false,
  "school": "Your School",
  "degree": "Your Degree",
  "graduation": "YYYY-MM"
}
```

Optionally create `application_profile/linkedin_application_profile.json` for richer application and shortlist context:

```json
{
  "preferred_name": "Your Name",
  "resume_path": "profiles/resume.pdf",
  "work_authorization": "Authorized to work in Canada",
  "requires_sponsorship": false,
  "notes": [
    "Python, machine learning, backend APIs, React, Node.js",
    "Add project and impact notes that should influence shortlist scoring."
  ]
}
```

The shortlist script ignores obvious contact fields when extracting skill signals, but these files are still private and should stay untracked.

## Configure The Saved Search

Edit `job_search/preferences/job_search_preferences.json`:

```json
{
  "keywords": "junior ai engineer",
  "location": "Canada",
  "posted_within_days": 7,
  "experience_levels": [
    "entry_level",
    "associate"
  ],
  "sort_by": "date",
  "easy_apply_only": false,
  "max_pages": 20,
  "session_name": "linkedin",
  "output_prefix": "linkedin_jobs_junior_ai_engineer_canada_last7days",
  "search_url_override": "",
  "raw_query_params": {}
}
```

Common fields:

- `keywords`: LinkedIn search keywords.
- `location`: LinkedIn search location.
- `posted_within_days`: one of `1`, `3`, `7`, or `30`.
- `experience_levels`: supports `internship`, `entry_level`, `associate`, `mid_senior`, `director`, `executive`.
- `sort_by`: use `date` for newest first.
- `easy_apply_only`: `true` adds LinkedIn Easy Apply filtering.
- `max_pages`: maximum LinkedIn results pages to scan.
- `session_name`: persistent Playwright browser session name.
- `output_prefix`: controls the generated export filenames.
- `search_url_override`: use only when you want to preserve an exact LinkedIn URL.
- `raw_query_params`: extra LinkedIn query parameters.

## Refresh A Job List

Preview the generated URL and output paths:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\update_linkedin_jobs_from_preferences.ps1 -PreviewOnly
```

Run the refresh:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\update_linkedin_jobs_from_preferences.ps1
```

Outputs are written to:

```text
job_search/exports/<output_prefix>.csv
job_search/exports/<output_prefix>.json
```

The refresh merges with the existing JSON export by `jobId`, preserving useful existing fields such as `firstSeenAt` and older descriptions when the latest scrape cannot fetch one.

To skip job description fetching for a faster but weaker run, call the lower-level export script with `-SkipDescriptions`.

## Generate A Shortlist

Preview the source export and output paths:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\shortlist_jobs_from_preferences.ps1 -PreviewOnly
```

Generate the default top 15 shortlist:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\shortlist_jobs_from_preferences.ps1
```

Choose a specific shortlist size:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\shortlist_jobs_from_preferences.ps1 -Top 8
```

Outputs are written to:

```text
job_search/shortlists/<output_prefix>_shortlist.csv
job_search/shortlists/<output_prefix>_shortlist.json
```

Shortlist scoring is transparent. The default weights are:

```text
skillMatch = 50
targetRole = 20
levelFit = 15
locationFit = 5
hiringSignals = 5
descriptionQuality = 5
```

The shortlist is intentionally centered on resume/job-description fit. Location and hiring signals are small tie-breakers because the saved search usually filters location already.

Each shortlisted job includes:

- `score`
- `fitTier`
- matched target role
- matched profile terms
- reasons
- concerns
- score breakdown
- job URL

## Applying To Jobs

This repo has a `job-apply` Codex skill for organizing application artifacts, but application submission should remain cautious:

- Never guess legal, work authorization, sponsorship, salary commitment, identity, OTP, or compliance answers.
- Pause for captcha, OTP, unclear legal/compliance prompts, or final submission ambiguity.
- Keep per-job artifacts in `job_applications/`.
- Generated application artifacts are private and ignored by Git unless only `.gitkeep` placeholders are committed.

## Privacy And Git Hygiene

The following are ignored by default:

```text
.secrets/
application_profile/
profiles/
job_search/exports/
job_search/shortlists/*
job_applications/run_logs/
job_applications/cover_letters/*
job_applications/profile_md/*
job_applications/question_answers/*
job_applications/submissions/*.json
```

Before committing, check:

```powershell
git status --short --ignored
git diff --cached --name-only
```

Use whitelist staging for public changes:

```powershell
git add README.md .gitignore scripts .codex/skills job_search/preferences/job_search_preferences.json
```

Avoid `git add .` unless you have reviewed ignored/private file behavior carefully.

## Useful Validation Commands

Check JavaScript syntax:

```powershell
node --check scripts\linkedin_scrape_jobs.js
node --check scripts\linkedin_login_if_needed.js
node --check scripts\shortlist_jobs.js
```

Check saved search preview:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\update_linkedin_jobs_from_preferences.ps1 -PreviewOnly
```

Check shortlist preview:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\shortlist_jobs_from_preferences.ps1 -PreviewOnly
```

## Troubleshooting

### `playwright-cli.cmd not found`

Verify that `playwright-cli` is installed and visible at:

```powershell
$env:APPDATA\npm\playwright-cli.cmd
```

The current scripts call that path directly.

### LinkedIn asks for login or verification

The browser session is headed and persistent. Complete login, captcha, or OTP manually. After that, rerun the script; the `linkedin` session should retain login state.

### No jobs were extracted

Possible causes:

- LinkedIn changed its DOM.
- The session is not logged in.
- The search has no results.
- LinkedIn rate limited or challenged the session.

Start with:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\update_linkedin_jobs_from_preferences.ps1 -PreviewOnly
```

Then open the generated URL in the persistent browser session and inspect what LinkedIn displays.

### Shortlist quality looks wrong

Improve `profiles/personal_profile.json` or `application_profile/linkedin_application_profile.json` with clearer target roles, skills, and project evidence. The shortlist algorithm can only match against the text it can read.

If many jobs lack descriptions, refresh the search with description fetching enabled.

## Typical Workflow

1. Fill local private files in `.secrets/`, `profiles/`, and optionally `application_profile/`.
2. Edit `job_search/preferences/job_search_preferences.json`.
3. Preview the LinkedIn search.
4. Refresh exports.
5. Generate a shortlist.
6. Review the shortlist CSV.
7. Apply manually or with a cautious application workflow.
8. Commit only public scripts, docs, skills, preferences, and `.gitkeep` placeholders.
