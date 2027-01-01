# Patient login checkpoints

## Checkpoint 1: account activation and recovery

GitHub Actions step **Checkpoint 1 — invitation setup and account recovery** runs synthetic mobile and desktop invitation/recovery checks. `npm test` additionally runs PostgreSQL tests for invitation ownership, expiry, revocation, single use, fresh-account signup, incomplete-registration recovery, and patient-record linking. The following login browser step also exercises successful pilot signup followed by logout and normal login.

For each real new patient, confirm that the clinician invitation status becomes accepted/account linked, and have the patient open their assigned program. An invitation being issued or copied is not proof of completed activation.

## Checkpoint 2: repeat access

GitHub Actions step **Checkpoint 2 — returning patient login and session persistence** runs `node tests/login-browser.mjs`. It checks ordinary password login, two independent browser sessions, refresh, session resume, logout, incorrect credentials, unconfirmed email, role-lookup failure followed by retry, stale invitation state, and unavailable optional browser storage on mobile and desktop viewports.

For a real newly activated patient, confirm they can sign out and sign in at `/login` using their account email and password. Repeat on a second device if available. Existing invitations are not needed for future sign-ins.

Both steps must pass before a login-related production release. Synthetic browser tests mock hosted Auth and database responses. PostgreSQL tests exercise authorization locally. Neither proves live email receipt, the correctness of an individual patient's password, physical-device behavior, or ongoing provider availability.

## Support and release investigation

Record the failing step, visible authentication code, approximate time and timezone, device/browser, and the patient's account email through the normal private support workflow. Never request or record their password, invitation URL, reset token, or access/refresh tokens.

- `invalid_credentials`: check the invitation email address; use password recovery when needed.
- `email_not_confirmed`: finish the invitation/confirmation process. If email does not arrive, the clinician can issue a scoped reset link from the patient record.
- `account_access_unavailable`: credentials were accepted, but role lookup or invitation linking failed. Retry, then check account association and database availability; a password reset alone may not resolve this.
- A signed-in patient without a linked record must explicitly complete eligible recovered setup or ask their clinician to check the invitation. Do not bypass ownership or role checks.

Use aggregate read-only production checks to find linked records with missing Auth accounts, no password, no email confirmation, or an unexpected profile role. Do not modify patient accounts just to investigate.

## Investigation on 2027-01-01

The deployed login page was reachable and its browser bundle pointed to Supabase project `tyhbfgdrvqwkpmenosta`. All 10 linked patient records had matching Auth accounts, passwords, confirmed status, and patient profile roles. Across all 21 Auth accounts, two lacked confirmation and two lacked a password; those counts alone do not identify the reported patient or prove an error. No linked-patient configuration defect was established.

The available recent Auth logs did not identify the reported failure. The Vercel 30-minute window was empty; the one-hour query was rejected by retention limits. These observations do not establish that login is issue-free.

Code inspection found unhandled exceptions after accepted credentials could leave login busy indefinitely. Optional localStorage failures could also stop login, and password-recovery exceptions could leave its form busy. The proposed change handles those failures with safe guidance and a retryable form. No production accounts, passwords, configuration, or database schema were changed during investigation. Production merge/deployment requires the user's final approval under `AGENTS.md`.
