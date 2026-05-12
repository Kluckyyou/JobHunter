# Repo Application Artifacts

Use `job_applications/` for generated application artifacts. Keep user-authored profile sources in `profiles/` and `application_profile/`.

## Artifact Folders

- `job_applications/cover_letters/`
  - Save per-job cover letter drafts that were generated or submitted.
- `job_applications/question_answers/`
  - Save question-and-answer notes for employer response questions that required non-trivial reasoning.
- `job_applications/submissions/`
  - Save concise per-job submission records with status, target URL, and evidence such as success text or blocker reason.
- `job_applications/profile_md/`
  - Save Markdown conversions of profile PDFs such as resume and portfolio for lower-token reading.

## Naming

Prefer deterministic filenames that include enough context to resume work:
- `<jobid>__<company>__<role>.md` for cover letters and question answers
- `<jobid>__<company>__<role>.json` for submission records

If a reliable LinkedIn or ATS job id is not available, replace the first segment with a date prefix such as `20260507`.

## Minimum Submission Record

Capture these fields when possible:
- `job_id`
- `job_url`
- `company`
- `title`
- `source`
- `status`
- `submitted_at`
- `evidence`
- `notes`
