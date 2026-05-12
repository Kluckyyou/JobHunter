# Repo Profile Contract

Use repo files as the source of truth instead of hardcoding applicant details in prompts or scripts.

## Canonical Files

- `application_profile/linkedin_application_profile.json`
  - Primary write-back file for stable applicant facts discovered or corrected during applications.
- `profiles/personal_profile.json`
  - Secondary profile file with overlapping contact and background data.
- `profiles/`
  - Folder for resume files and any future supporting files the user places there.
- `profiles/portfolio.pdf`
  - Portfolio source to mine for project evidence when writing cover letters or answering project-based questions.
- `job_applications/profile_md/`
  - Preferred low-token Markdown copies of profile PDFs when they exist.

## Current Expected Inputs

Read these fields when present:
- First name / preferred name / last name
- Email
- Phone
- Location
- Street address line 1
- Postal code
- Resume path
- Work authorization
- Sponsorship requirement
- LinkedIn / GitHub / website
- School / degree / graduation
- Portfolio projects, impact statements, and technical evidence from `portfolio.pdf` or its Markdown conversion

Treat minor key-name differences across files as aliases. Common pairs in this repo:
- `first_name` and `first name`
- `last_name` and `last name`
- `preferred_name` and `preferred name`
- `requires_sponsorship` and `needs_sponsorship`
- `linkedin_profile` and `linkedin`
- `portfolio_url` and `website`
- `github_url` and `github`

## Resume Selection

Prefer the newest role-specific resume in `profiles/` when the target role and file naming clearly match. If there is only one resume, use that one.

## Markdown Copies

If `job_applications/profile_md/resume.md` or `job_applications/profile_md/portfolio.md` exists, prefer reading those before re-reading the source PDFs. Use the source PDFs only when the Markdown copy is missing or obviously incomplete.

## Write-Back Rules

Write back only stable facts that are useful across future applications:
- Address corrections
- Postal code
- Preferred phone or email actually used in successful submissions
- Work authorization or sponsorship status
- Reusable profile links

Do not write back:
- Per-job answers that are specific to one employer
- Temporary OTP codes
- Session-specific ATS state
- Passwords unless the user explicitly asks to store them in a profile file

When updating stable facts, keep both JSON profile files aligned if both contain the same concept.

## Missing Data Policy

Try these sources in order:
1. `application_profile/linkedin_application_profile.json`
2. `profiles/personal_profile.json`
3. `job_applications/profile_md/*.md`
4. Resume or portfolio content already visible in the application flow
5. Explicit user messages from the current conversation

If the answer is still missing and the field matters legally or operationally, ask the user directly instead of inventing one.
