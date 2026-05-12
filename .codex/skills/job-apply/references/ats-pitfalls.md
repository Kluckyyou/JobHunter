# ATS Pitfalls

Use this file as the short playbook for the ATS families already encountered in this repo.

## Cross-Portal Rules

- Keep the browser headed and persistent so the user can intervene.
- Reuse existing accounts before creating new ones.
- Do not brute-force passwords. One failed login is enough to switch to reset flow.
- If captcha appears, stop and ask the user to complete it in the open browser.
- If email verification or reset links are required, ask the user for the code or confirmation after they click the link.

## LinkedIn Easy Apply

- Look for explicit success text after submit.
- If the form shows only one selectable email and it differs from the profile default, ask before submitting.
- Resume upload may stick even after backing up a step; verify the selected file name before continuing.

## Workday

- Workday often saves partial progress but may dump the user back to an earlier step after reload or generic error pages.
- If a draft reopens at an earlier step, keep going forward rather than re-entering everything immediately; many fields will already be populated.
- Custom Yes/No dropdowns can silently fail to persist. Re-snapshot after scripted answers and verify them again on the review page.
- Autofill can produce strange but non-blocking values, especially education years or combined company/location text. Fix only if blocked, legally sensitive, or clearly wrong on final review.
- Final success evidence is usually a candidate home page status like `已收到申请` or a submitted dialog.

## iCIMS

- iCIMS can embed the application inside one or more iframes. Use frame-aware targeting.
- If the create-account page says the email is already in use, stop and switch to `Returning Candidate` or `Log back in!`.
- iCIMS custom combo boxes and country/state selectors are brittle. Normal click/select may fail; use narrow `run-code` helpers if needed.
- hCaptcha may appear near the bottom of the page and block `Next`. This cannot be completed automatically.
- Password reset usually sends email links rather than inline verification.

## Ashby

- Forms are usually structurally clean and easier to automate.
- Still verify the final submit state; Ashby success pages often show concise text like `Success` or `Your application was successfully submitted`.

## Greenhouse and Generic Company Portals

- Expect hidden required questions below the fold.
- Scan the whole page before concluding a disabled submit button is unexplained.
- When external portals split account creation and application, prefer logging in with an existing account if the email is recognized.

## Submission Review Checklist

Before the final click, verify:
- Job title matches the target role
- Applicant email and phone are correct
- Resume file name is the intended one
- Work authorization and sponsorship answers are consistent
- Legal/compliance Yes/No answers match explicit user guidance
- The page offers a real submit action, not just `Save` or `Continue`

