---
name: job-apply
description: Apply to jobs through LinkedIn and external ATS portals with a headed persistent browser workflow. Use when the user asks to apply to jobs, submit job applications, process a CSV of job links, handle a list of job URLs, work through specific LinkedIn postings, or continue an interrupted application. Covers LinkedIn Easy Apply plus external systems such as Workday, iCIMS, Ashby, Greenhouse, and company career sites; loading local profile data and resume files; skipping jobs already applied to; filling forms; recovering existing ATS accounts; and pausing only for human-required blockers such as captcha, email codes, or unknown compliance answers.
---

# Job Apply

Read [references/repo-profile-contract.md](references/repo-profile-contract.md) first for local file paths and write-back rules. Read [references/ats-pitfalls.md](references/ats-pitfalls.md) before the first submission in a batch.
Read [references/repo-application-artifacts.md](references/repo-application-artifacts.md) before writing cover letters, question-answer notes, or submission records.

## Run Setup

Use the `playwright-cli` skill with a headed persistent session. Reuse an existing session when possible so LinkedIn and ATS logins survive across jobs.

Keep the original job source open:
- If the user gives a CSV, read the rows in order and use the job URL column.
- If the user gives URLs directly, preserve that order.
- If the user gives a target count, stop after that many successful or conclusively skipped jobs.

## Batch Workflow

1. Load the canonical applicant data from the repo files in `references/repo-profile-contract.md`.
2. Load the best available resume and portfolio evidence, preferring Markdown copies under `job_applications/profile_md/` when present.
3. Open each job posting and decide whether it is already applied, Easy Apply, or an external ATS flow.
4. Skip jobs that already show clear submission evidence.
5. Complete the application or pause only for a blocker that requires user action.
6. After each job, write a concise status record so the user can resume later without re-reading the whole session.

## Per-Job Execution

For every target job:

1. Open the LinkedIn posting or ATS URL in a dedicated tab.
2. Look for explicit status text such as `Applied`, `Application submitted`, `Application received`, or a clear success page.
3. If already applied, record it and move to the next job.
4. If LinkedIn Easy Apply is available, prefer it unless the user asked otherwise.
5. If the flow leaves LinkedIn, keep the LinkedIn tab open and continue in the external ATS tab.

## Cover Letters And Response Questions

If a cover letter is optional and the page supports text entry or upload without adding unreasonable friction, generate one tailored to the role and submit it.

Build cover letters from:
- job description and employer context visible on the page
- stable facts from the JSON profile files
- project evidence from `profiles/portfolio.pdf` or `job_applications/profile_md/portfolio.md`
- the selected resume

Keep the tone direct and specific. Avoid generic filler. Save the draft under `job_applications/cover_letters/` before pasting or uploading it.

If the application includes response questions:
- answer from repo profile data, resume evidence, portfolio evidence, and prior confirmed user messages
- keep answers concrete and aligned with the job requirements
- save non-trivial answers under `job_applications/question_answers/`
- ask the user only when the answer would otherwise require guessing about legal, compensation, relocation, or employer-specific commitments

## Form-Filling Rules

Start from repo profile data and resume upload, then verify every required field before continuing.

Prefer exact page evidence over assumptions:
- Read visible labels before answering.
- Re-snapshot after scripted dropdown or radio interactions on fragile ATS pages.
- On final review pages, verify identity fields, contact data, work authorization, sponsorship, and all legal Yes/No answers before submitting.

Do not guess answers for legal or compliance questions unless they are already:
- Present in the profile JSON files
- Directly inferable from the resume or prior user messages
- Explicitly confirmed by the user in the current session

If resume autofill mangles non-blocking details, avoid churn unless:
- Validation blocks progress
- The field is legally sensitive
- The value is materially wrong on the final review page

If a job asks for freeform narrative answers:
- prefer concise evidence-rich answers over aspirational language
- cite specific projects, tools, impact, or coursework from the resume or portfolio
- keep the response aligned with the requested length instead of pasting long essays

## ATS Handling

Use the ATS-specific guidance in [references/ats-pitfalls.md](references/ats-pitfalls.md).

Default recovery pattern:
- If account creation says the email already exists, stop creating a new account and switch to returning-candidate login immediately.
- If login fails once with the known password, move to password reset instead of retrying repeatedly.
- If an ATS sends email codes or reset links, ask the user for the code or confirmation after they click the link.
- If captcha appears, hand off to the user in the headed browser and continue after they confirm it is solved.

## Browser Tactics

Use snapshots often. Prefer element refs from snapshots, but switch to targeted `run-code` helpers when custom widgets or iframe-heavy portals ignore normal click/select behavior.

Keep helpers narrow:
- Scope them to the current form only
- Use them to set fragile dropdowns or custom combo boxes
- Re-snapshot after they run to confirm the page actually accepted the value

Accept `beforeunload` dialogs only when intentionally navigating to login, reset-password, or a new ATS page.

## User Handoff

Ask the user concise, exact questions only for blockers that truly need human input:
- Captcha completion
- Email or SMS one-time codes
- Password reset confirmation
- Missing salary, address, work authorization, sponsorship, or compliance answers
- Confirmation when a form offers multiple valid email choices and only one will be submitted

When pausing, report:
- Which job is blocked
- Which tab or page they should look at
- The exact next input you need

## Persistence

Write stable newly learned profile data back to `application_profile/linkedin_application_profile.json`. Mirror the same stable values into `profiles/personal_profile.json` when you corrected repo-level profile facts such as address, phone, links, or work authorization.

Write generated application artifacts to `job_applications/`:
- cover letters to `job_applications/cover_letters/`
- question-answer notes to `job_applications/question_answers/`
- per-job status records to `job_applications/submissions/`

Do not write secrets into the skill itself. Keep secrets only in user-provided profile files if the user explicitly wants them stored.

If Markdown profile copies are missing and a local Python environment with `markitdown` is available, use `scripts/convert_profile_pdfs_to_md.py` to convert profile PDFs into `job_applications/profile_md/` before a large batch. If Python or `markitdown` is unavailable, continue with the source PDFs and note the limitation.

## Completion

After submission:
- Capture the exact success wording or success URL
- Save a per-job submission record under `job_applications/submissions/`
- Tell the user whether the job was submitted, skipped as already applied, or blocked
- Summarize the batch status in a short list
