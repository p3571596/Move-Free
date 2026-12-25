# PYH labs — optional movement video launch review

Status: draft for practice approval; real-patient uploads remain disabled. December 25, 2026.

Practice: PYH labs. Jurisdiction: Massachusetts, USA. Population: adults and minors, subject to verified consent authority. Privacy / deletion contact: 707-317-0231.

## Mandatory production privacy and HIPAA acceptance criteria

User requirement: production must use a high-assurance privacy and HIPAA standard. These are release requirements, not claims that the current deployment meets them. Keep real-patient movement uploads disabled until a named reviewer records evidence for every applicable requirement. A successful build or vendor BAA alone is insufficient.

- Document a practice-specific security risk assessment, data-flow inventory, minimum-necessary collection, vendor/subprocessor coverage and remediation of material findings. Obtain an independent security review before enabling real-patient movement uploads.
- Verify signed BAAs and eligible product coverage for every PHI processor, including Functions, scanner Sandbox, storage, backups, and any monitoring or messaging service. No PHI in development, preview, AI providers, analytics, session replay, unapproved integrations or support exports.
- Verify transport and at-rest encryption for application data and backups; document key/secrets ownership and rotation. Keep production credentials separate from preview, out of client bundles and source control, and restrict operator access.
- Require MFA for workforce and privileged access, least-privilege roles, timely access revocation, protected sessions and inactivity timeouts. Test authorization at the API, database and Storage layers, including revoked sessions, account linkage changes and minor/proxy authority. Do not assume these additional controls are implemented solely because movement RLS tests pass.
- Keep recordings private, with authenticated short-lived playback authorization, no public media URLs, no shared/CDN caching of PHI and no PHI-bearing browser persistence. Verify security headers, error handling, logging/redaction, rate limits and abuse controls for the complete production flow.
- Retain access and administrative audit trails in protected storage with access review and monitoring. Establish incident response, breach assessment/notification, recovery responsibilities and an on-call escalation process. Keep raw recordings, clinical text and tokens out of diagnostic logs.
- Approve Massachusetts-appropriate retention, legal holds, verified privacy/deletion request handling and minor-consent procedures. Verify encrypted, access-controlled media backups, retention expiry and restoration tests; database backups do not replace object backups.
- Require clean media inspection before playback, scanner freshness monitoring, dependency/security scanning, end-to-end security regression tests and a documented rollback/disable procedure. Record reviewer, date, evidence references and outstanding exceptions; unresolved material findings block launch.

HIPAA compliance involves ongoing administrative, physical and technical safeguards. This checklist and software implementation do not constitute a compliance certification. The practice remains responsible for approved policies, workforce procedures and vendor agreements.

## Three launch blockers

1. **Consent, retention and minors:** practice identity and contact are supplied. The application captures the exact notice version/text and server timestamp for each submission. The practice must approve this notice and its retention schedule, identify whether it is a regulated PT facility or another practice type, and document who may consent and access each minor's account. No age or guardian relationship is assumed from an account login.
2. **Vendor agreements and configuration:** Vercel is currently Hobby. Upgrade to an eligible Pro or Enterprise arrangement and complete the HIPAA BAA/add-on process before PHI processing; confirm the agreement covers Functions and Sandbox used here. Supabase is Pro, but signed BAA, HIPAA add-on and project High Compliance evidence have not been verified. Enable required project protections and arrange separate protected Storage-object backups with a restore test. Database backups alone do not include Storage objects. No paid upgrade or legal agreement has been accepted by this implementation.
3. **Media safety:** new uploads enter quarantine. A secret-authorized, patient-scoped server worker checks ClamAV signatures, actual container/codecs, measured duration, dimensions and full decoding in a network-denied ephemeral Vercel Sandbox. No clinician playback/review is allowed before a clean result. Scanner images are rebuilt daily; stale/missing scanners fail closed. Synthetic local tests and build pass; hosted end-to-end validation must also pass before promotion.

## Proposed patient notice — not yet approved

Sharing a movement video with PYH labs is optional. You may continue your exercise plan and mark exercises done without recording or uploading a video. If you choose to share, the recording and your question will be available to your specifically assigned treating clinician, with any later treatment handoff separately authorized and recorded. Your clinician may send feedback through your care messages. This feature is not continuously monitored and is not for emergencies.

Keep other people and unnecessary identifying information out of the recording. Uploaded files undergo automated file-safety checks before clinical viewing. PYH labs uses contracted hosting and storage providers to process and protect recordings. A rejected file is not available for clinician playback.

You can withdraw sharing consent or request deletion in the app, or call PYH labs at 707-317-0231. A withdrawal stops in-app playback. It does not guarantee immediate erasure: records required for care, legal retention, legal holds or authorized backups may need to be retained. PYH labs will review and respond to your request and explain any applicable retention requirement. Retained records remain access controlled. Contact PYH labs about privacy, consent authority, access or deletion.

Consent checkbox: “I have read this notice, am authorized to consent, and choose to share this recording with PYH labs for my care.”

Do not publish this notice as approved until the practice has approved the retention schedule below, vendor evidence, response process and minor-consent workflow.

## Retention and deletion decisions to approve

HIPAA does not specify a clinical medical-record retention period. The practice must identify the rules applicable to its license, facility status, payers and records, including minors and legal holds. For a Massachusetts PT facility subject to 259 CMR 6.02(7), the rule includes at least seven years after the last patient encounter for a patient treated on or after the second birthday, and at least until the ninth birthday for treatment before age two; the facility rule also specifies off-site weekly backups. Applicability to a solo practice must be reviewed, rather than assumed.

Proposed operational rule for approval: treat a submitted recording used in care, its consent and review as part of the clinical record; tie its retention eligibility to the practice-approved record schedule and last encounter; suspend disposal under a legal hold. Set a separate, approved short disposition period for abandoned/rejected uploads after security or incident holds are resolved. Do not delete by upload age alone. Unsubmitted local previews never leave the patient's device.

The existing deletion request immediately removes playback and records the request while preserving bytes pending operator review. Automatic physical deletion is intentionally not enabled before approval. An authorized operator must verify identity/authority, classify the record, document the decision and date, remove eligible objects through the Storage API, verify removal, and retain the minimum audit evidence. A backup policy must document encryption, access, retention/expiry, restore procedures and how deletions are handled after a restore; do not promise instant deletion from immutable backups.

For minors, verify authority and document an expiration/review date before enabling uploads. A legal representative's authority and a minor's ability to consent or restrict disclosure depend on the treatment context. Do not share a minor's records with an adult merely because they identify as a guardian. The current application uses one verified consenting account per patient; it does not provide a separate guardian portal or proxy-account linking workflow.

## Operator launch sequence

1. Approve the practice notice, retention schedule, minor workflow and privacy-request process. Record named approver, date and references.
2. Complete and retain vendor BAAs and product coverage confirmation. Configure Supabase HIPAA/High Compliance requirements, access restrictions and recoverable private-media backup; test a restore without exposing PHI to testing.
3. Deploy the migration and code to an isolated preview first. Provision a unique server-only `MOVEMENT_MEDIA_WORKER_SECRET`; store only its SHA-256 hash in `private.movement_worker_credentials`. Provision `CRON_SECRET`, build a clean scanner with the protected refresh route and verify daily refresh. Never use preview credentials or databases in production.
4. Run synthetic upload → quarantine → clean → clinician playback/review → patient message, no-upload Done, malicious/invalid/too-long rejection, relationship denial, withdrawal and scanner outage tests. Confirm all CI checks pass.
5. Deploy to production with real-patient access still disabled. Review account/BAA/project/backup evidence and record it in `private.movement_practice_policy`. Only then set the individual approval fields true; no migration marks those checks complete.
6. Verify each patient's consenting account and authority in `private.movement_consent_authorizations`, then create a time-bounded, exact patient/clinician non-synthetic grant. Begin with a small practice-approved cohort. Do not enable a global grant.
7. Monitor scanner refresh and quarantine failures, privacy requests, access audit and backup restore checks. On failure, disable grants; recordings remain private.

Never set approval flags merely to bypass the gate. Clinical and contractual approval is a human practice decision; these checks do not certify compliance.

## Sources checked

- [Vercel HIPAA guide](https://vercel.com/kb/guide/hipaa-compliance-guide-vercel)
- [Supabase HIPAA compliance](https://supabase.com/docs/guides/security/hipaa-compliance) and [HIPAA projects](https://supabase.com/docs/guides/platform/hipaa-projects)
- [Supabase backup scope](https://supabase.com/docs/guides/platform/backups)
- [Massachusetts 259 CMR 6, PT facilities](https://www.mass.gov/doc/259-cmr-6-physical-therapy-facilities/download)
- [Massachusetts confidential health information guide](https://www.mass.gov/info-details/guide-on-the-disclosure-of-confidential-information-health-care-information)
- [HHS medical-record retention FAQ](https://www.hhs.gov/hipaa/for-professionals/faq/does-hipaa-require-covered-entities-to-keep-medical-records-for-any-period/index.html)
