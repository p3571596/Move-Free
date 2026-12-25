# Patient movement feedback — synthetic pilot release review

December 25, 2026. **Synthetic preview only; not ready for real-patient use.** Production and the user's real clinician account are unchanged. Do not merge, apply these migrations to production, or deploy to production without final user approval after release gates are closed.

## Review targets

- Branch: `feat/patient-movement-review`
- Draft PR: https://github.com/p3571596/Move-Free/pull/26
- Isolated Supabase: `hkzmzbxkgdenxvxrcwiw` (`patient-movement-review`), created without production data.
- Initial working preview: https://move-free-74oaav9vs-phmhhcynk5-2739s-projects.vercel.app
- Latest preview: use the latest READY deployment on PR #26; branch-scoped public Supabase URL/key point exclusively at the isolated branch.
- Baseline full CI: https://github.com/p3571596/Move-Free/actions/runs/51804293206 — both jobs passed.

## Existing application audit

Main already contains the patient-directed individual Done workflow, structured/ranged prescriptions, progression and repeating cycles, clinician Today, Patient Log, care_messages, personalized demonstration videos, and separately gated AI demonstration generation. Private demonstration storage uses `exercise-video-preview`; generated demonstrations use `exercise-generation-private`. The earlier `performance` prototype uses the demonstration asset table but current restrictive pilot policies disallow its patient uploads. It is not reused for this feature.

Open PRs #5, #7 and #15 and all remote branches were inspected. Existing Work chats including periodization, progression, patient-directed workflow, invitations and Stage 2 pilot integration were identified; no other Move Free chat was active in the retrieved inventory. Main already contains the cycle handoff repair and current product principles. Unrelated branch tips were left unchanged. Production schema/storage were read only.

## Implemented workflows

**Patient:** Program → assigned exercise → optional Record Video / Upload Video → local preview → retake/replace/cancel → optional question/view → consent → Send to Therapist. Native mobile capture requests the rear camera; device camera switching depends on OS support. MP4/WebM/MOV are accepted, with a default 30-second / 25 MiB cap. Progress, network/timeout errors, retained retry selection, idempotent reservation/finalization, and a synchronous duplicate-send guard are present. Device-provided duration is checked before sending. Video history/status remains inside Program and Messages. Done remains visible, separate, and is never called by a video operation.

**Clinician:** Today shows only awaiting-review exceptions, without thumbnails. Its link opens the correct Patient Workspace → Patient Log → Movement Review entry. Reviews show secure playback, question, view/date when known, saved prescription/version/cues, and chronological prior records. Private observations and draft guidance are separate from published messages. Save private draft, Mark Reviewed, Send Feedback, Request Another Video and an unable-to-assess text shortcut require explicit action. Published feedback is inserted atomically into existing care_messages and links back to the video. No new patient navigation tab or competing chat store was added.

Prescription snapshots preserve exercise/assignment identity, numerical/ranged FITT, program version and complete approved progression document. In an active dated session the server resolves the approved day/cycle dose using the application's existing progression resolver, preserving revision, template, scheduled date, timezone and day cues. Historical snapshots are not rewritten by later program changes. Uploaded recording dates remain unknown rather than being inferred from the submission time.

## Database and storage

Three additive migrations, applied only to the isolated branch:

1. `20261225145513_patient_movement_review.sql`
2. `20261225151025_movement_session_prescription_snapshot.sql`
3. `20261225151530_movement_audited_handoff.sql`

Public tables: movement_video_submissions and clinician-only movement_video_reviews. Private operator tables: movement_pilot_grants, movement_access_audit, movement_review_events, movement_handoff_grants. RLS is enabled throughout; operator tables grant no browser privileges. Public writes are through narrowly authorized RPC wrappers over private functions with explicit EXECUTE grants and empty search paths. Direct patient/clinician mutation of clinical snapshots, statuses and notes is denied.

`care_messages.movement_submission_id` links published feedback; restrictive policies prevent clients forging linked messages and prevent a newly assigned clinician from inheriting linked content without record-specific authorization. Its author FK references auth.users, because valid treating accounts need not have the optional profiles row. Existing message kinds and unlinked messages remain unchanged.

New bucket: `patient-movement-private`, private, 25 MiB maximum, MP4/WebM/MOV MIME allowlist. Paths are opaque `<submission UUID>/source`. It has separate policies from demonstration and generation buckets. Upload requires an authorized patient reservation created within two hours; no overwrite/update/delete/list/sign policy is granted to browsers. Finalization checks actual storage metadata size/MIME against the reservation. Reservations are serialized per patient and capped at ten per day.

`/api/movement-video` verifies the Supabase user and a fresh database authorization RPC for every playback/range request, then streams Storage with the user's JWT so Storage RLS also applies. Responses are no-store, referrer-free and nosniff, with byte-range support. Playback sessions last 60 seconds in the player; expired or excessive future windows return 410. There are **no bearer playback URLs**: sharing the API address alone grants nothing. A user who remains authorized can request another session, while revoked treating relationships fail immediately on subsequent requests. Already-delivered bytes cannot be recalled.

## Access and treatment handoffs

Both the submitting patient identity and the active treating clinician relationship must match a verified, enabled, unexpired operator grant. Grants are synthetic-only by database constraint and migration enables no accounts. The preview contains two synthetic patient relationships under one synthetic clinician (one for negative access tests), plus unrelated clinician/admin fixtures. No real clinician or patient was enabled.

Ending the relationship or disabling/expiring the grant blocks further media access. Changing patient ownership and updating the pilot grant does not automatically transfer old recordings. For an approved treatment handoff, a separately governed database operator must:

1. Verify the receiving clinician, current treatment relationship, consent/record access authority and documented handoff reason.
2. Change the authorized care relationship through the clinic's approved case-management procedure; update the synthetic pilot pair grant when applicable.
3. Call private.authorize_movement_handoff(submission UUID, receiving clinician UUID, documented reason) only for records approved for transfer. This function is unavailable to anon/authenticated/browser clients and is not exposed as a public RPC.
4. Verify new-recipient access, former-recipient denial and audit events. Original submission recipient/reviewer identities and immutable review events remain preserved. New review drafts identify their actual author.

Grant and handoff changes record before/after details, database operator/session identity, reason and timestamp. Routine administrators cannot browse videos. No break-glass, bulk export, ordinary-admin access or public handoff interface was added; exceptional legal/security access requires separately approved governance and operator audit.

## Consent, withdrawal and retention

The synthetic notice is `movement-synthetic-v1`; the server accepts only that version and records its own consent timestamp. The patient must affirm consent before submission. The notice covers purpose, recipient, private storage, pilot preservation, privacy/background guidance, withdrawal/deletion requests and retention limits, nonurgent use, asynchronous limitations and the explicit no-AI boundary. It is **not a practice-approved real-patient consent**.

A patient deletion/withdrawal request records its time and changes the retention state, stopping new patient/clinician media playback and review. Clinical messages and records remain preserved pending adjudication. No automatic deletion period is invented. Hard deletion, legal holds, failed-upload cleanup and backup erasure are operator release gates, not claimed as implemented automated lifecycle behavior. No browser can delete records or bytes directly.

## Clinical documentation and AI boundary

Submission, review and publication times and actual actors are preserved; private immutable review events retain drafts/observations and linked published message identities. Mark Reviewed sends no feedback. No analysis, diagnosis, safety score, automatic progression or engine input is generated from video. Clinical program edits use the existing reviewed Program Builder flow separately. Missing movement observations remain unknown. No patient movement media is sent to an AI model, external media provider, training job or research pipeline; this bucket is not connected to existing AI demonstration routes.

## Validation evidence

- 78 existing unit tests passed.
- New real PostgreSQL/PGlite suite passed: fail-closed/expired grants; correct patient and exact clinician; another patient under the same clinician; unrelated clinician/admin/anonymous restrictions; direct write and linked-message forgery; size/MIME/duration/consent limits; missing/mismatched Storage objects; immutable snapshots; idempotent reservations, submission and publication; private notes; reviewed-without-message; reviewed guidance in care_messages; relationship revocation; operator-only record-specific handoff; deletion hold; audit events; and Done independence.
- Added regression for exact approved day override/revision/cues and unchanged earlier prescription snapshots.
- Live isolated Supabase: password sign-in, actual 2-second silent synthetic WebM upload/download, exact clinician/patient access, unrelated clinician/admin/other patient denied, signed URL creation denied, private notes hidden, feedback published once.
- Hosted API: anonymous 401, authorized 200, unrelated/admin/other patient 404, ranges 206, no-store, expired/future playback windows 410. No protected media was fetched externally.
- Hosted browser: patient local preview duration 2 seconds, consent disabled-send gate, upload → awaiting review, separate Done with zero activity records; clinician Today → correct Patient Log; private draft creates zero messages; explicit additional-view request creates one message and updates status; patient Messages shows published guidance with related-video links; private player loaded media metadata successfully.
- 390px mobile and 1280px desktop layouts checked. Patient and clinician mobile content width equaled viewport width (390px), with no horizontal overflow. Screenshots are included in the delivery report.
- Lint, TypeScript and production build passed on the initial full CI; final follow-up checks are recorded on PR #26. One pre-existing unused-variable lint warning remains in the SMS test.
- Supabase security advisor: zero ERROR/WARN findings. Eight INFO notices concern intentionally deny-by-default private tables (four inherited, four new). See https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy.
- Existing relationship, patient-directed session, progression/cycle, private demonstration, invitation recovery and browser regression suites passed in baseline full CI.

## Production release blockers

1. Confirm HIPAA applicability and execute/verify applicable BAAs, covered services/plans and configurations for Supabase, Vercel, logging, monitoring and backup processors. Private storage alone is insufficient. Contractual status and encryption/backup configuration were not verified from connector access. HHS guidance: https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/business-associates/index.html.
2. Obtain practice-approved consent/privacy wording, a concrete clinical-record retention schedule, legal-hold rules, deletion authorization and backup retention/erasure procedures. Implement and test an audited deletion/cleanup worker before actual records are accepted.
3. Add isolated server media inspection/quarantine and malware checking. Current enforcement checks actual byte size and stored MIME, but the container/codec and duration originate from client metadata and are not independently attested. File extension/MIME filtering does not establish safe file contents. No external scanner was introduced without vendor review.
4. Review workflow ownership, monitoring/escalation, licensure/telehealth scope, informed consent, documentation, professional liability and billing with the practice. No response SLA or clinical validation is promised.
5. Test physical iOS/Android front/rear camera behavior, MOV/HEVC/MP4/WebM codec handling, orientation, cellular interruption/retry, backgrounding and installed PWA behavior. Desktop responsive checks do not prove hardware behavior.
6. Approve storage/egress quotas, costs, audit retention, upload-rate monitoring, abandoned-upload cleanup, operator handoff identity/change approval and exceptional access procedures. The preview branch may incur ongoing branch compute/storage charges; retire it only after the synthetic review is finished.
7. Complete final practice/security acceptance, identify the user's verified clinician account and explicitly designate any synthetic patients for a production pilot. Production migration and deployment still require final user approval. Keep real-patient uploads disabled.

## Recommended next steps

Review the synthetic preview and screenshots, approve consent/retention/vendor decisions, implement isolated media inspection and lifecycle automation, complete physical-device acceptance, then review a production release checklist. The feature is suitable for synthetic workflow evaluation only at this stage.


## Launch readiness update (December 25, 2026)

See `docs/movement-launch-readiness.md` for the PYH labs Massachusetts draft, vendor evidence requirements and guarded production rollout. New media is quarantined until server file inspection passes; submission no longer means immediate playback. `tests/movement-live.mjs` now requires `MOVEMENT_TEST_BASE` for the isolated hosted scan route. Real-patient access remains disabled pending approved policy, vendor coverage, backup and consent-authority evidence.
