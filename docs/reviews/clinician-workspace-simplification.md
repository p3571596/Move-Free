# Clinician workspace simplification — review build

Branch: `codex/clinician-workspace-simplification`. Production has not been merged or deployed.

## Audit

The existing patient workspace already had four routes. Clutter came from progression summaries repeated in Summary, Progress and Program; a separate movement review block before the activity history; full event bodies expanded by default; multiple evidence sections around engine output; and eager exercise demonstration metadata loading. The existing program builder already supplies focused prescription, progression and cycle editors, so it is retained.

## Changes

- Keep Summary, Progress, Patient Log and Program with one main reading surface and a persistent, responsive patient header.
- Retain Summary review drafts during category changes. Preserve browser Back/Forward navigation and move focus to the active category heading.
- Summary prioritizes the functional goal, review-window changes and a concise decision-support conclusion. Evidence, provenance, limitations and progression criteria are available under “Why this recommendation?”. Activity interpretation caveats are expandable.
- Safety findings remain visible above the workspace on all categories and within decision support. Unknown safety information remains unknown. Approval, modification and rejection still use the existing review workflow.
- Progress shows goal baseline/current/target and the available first-to-latest numerical symptom reports, with secondary charts expandable. Symptoms are not presented as functional recovery.
- Patient Log combines video submissions, feedback messages, exercise activity, symptoms, measurements, followups and prescription history chronologically. Filter or select short summaries to inspect details. Movement review uses the existing authorized review component. Filtering and switching categories retain opened video review drafts.
- Program retains the approved weekly/cycle schedule, individual numerical prescriptions and existing focused builder. Exercise demonstrations load only after their details are opened. High/Low/Recovery, exact/ranged FITT, and advanced cycle logic are unchanged.
- No authorization, database schema, clinical engine rules or mutation APIs were changed.

## Preview

Run `WATCHPACK_POLLING=true npm run dev -- --webpack -H 127.0.0.1 -p 3117`, then open http://127.0.0.1:3117/workspace-preview.

The synthetic design preview reuses the patient header, review brief, decision engine presentation and prescription fields. Its timeline and program schedule are illustrative. It does not replace authenticated acceptance testing. The existing /workflow-preview remains available for progression editing.

## Validation

- Existing automated suite: 78 tests passed, zero failed.
- TypeScript: `tsc --noEmit` passed after final fixes.
- ESLint: changed components passed. `git diff --check` passed.
- Connected browser: category navigation, keyboard evidence disclosure, video-only filtering, retained review draft, and numerical range editing verified against synthetic preview.
- Mobile: 390 × 844. No horizontal overflow in Summary and Program. No eager video/iframe elements. Desktop and mobile screenshots captured.
- Standalone Playwright acceptance script added as tests/workspace-browser.mjs, but its Chrome launch was blocked by OS sandbox permissions. Its axe checks did not execute; no automated WCAG conformance claim is made.

## Remaining acceptance checks

Authenticated review saving, program saving, private video playback, feedback publishing, real-record history, and browser Back/Forward on the authenticated patient routes require an authorized test session. Full production build and comprehensive screen-reader testing have not been completed. Core workspace data still loads through the existing authorized loader; messages/videos are capped at the existing latest 100 records with no new pagination. Review drafts survive category changes in the current page, not refreshes or navigation away to the program builder.

Automatic approval review rejected an attempted removal of the duplicate Summary safety banner, citing possible loss of visible alerts. The duplicate banner was retained; no safety suppression was applied.

## Approved UI-only production release

The user approved deployment on December 25, 2026. Production was at `1799c39`; the earlier design branch also contained the separate, unreleased movement-video pilot. This release is based directly on production and excludes that pilot's patient upload UI, media endpoints, grants, schema and migrations. The production timeline retains existing activity/messages and expandable details. Video timeline integration remains on the isolated design/pilot branch until its own release gates are closed. The synthetic preview's video event is illustrative, not an enabled production feature. No database changes are part of this release.
