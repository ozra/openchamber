---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-20 09:46
complexity: large
estimated_effort: "5"
ended: 2026-12-22 09:21
---
# Support shared OpenCode and upgrades in instruction history and chat editing on Windows and Linux

## Goal
Keep the independently running local OpenCode service. Restore instruction history and human file editing across compatible upgrades, including Windows clients.

## Background
The live installation attaches to a local shared service. The viewer and editor require a managed child. The reader found rows and verified boundaries in 30 of 30 recent top-level sessions. Reconstruction checks for exactly 2.4.2 while the installation runs 2.6.3.

## Requirements
Use the existing shared routes and UI so every client gets the same checks. Verify local shared service identity, database and session before reading or editing. Reject arbitrary external endpoints even on loopback. Preserve managed mode, authentication, user opt-ins, reference checks and outside confirmation.

Check schema and prompt capabilities independently. Support current OpenCode and compatible upgrades without exact release equality. Keep verified rows on partial reads. Explain unsupported sources, missing templates and access denial without exposing protected content.

Support normal editing from Windows. On a native Windows host use safe Windows path and file handling if required. Keep Linux privileged editing opt-in and dependent on administrator policy. Explain unavailable elevation.

## Acceptance criteria
- [ ] Shared and managed sessions show verified records after reopening. Incompatible data or unavailable reconstruction does not hide readable records.
- [ ] Verify current templates and agent overrides, a compatible upgrade and an unsupported shape.
- [ ] Open, save and reopen a referenced file from Windows. Reject stale, redirected, unverified and unauthorized targets. Verify denied elevation preserves the draft.
- [ ] Verify service switches cannot mix databases or authorize edits on another host.

## Out of scope
Windows elevation, installing privileged helpers, changing OS policy, service ownership or deployment.

## Comments

### 2026-12-20 09:50 · GPT-6.3 Astra (ses_d6d3526e3ffePhtIMwpSeB01a6)

Set complexity=large; estimated_effort=5; status=ready.

### 2026-12-20 09:50 · GPT-6.3 Astra (ses_d6d3526e3ffePhtIMwpSeB01a6)

Set status=in-progress.

### 2026-12-20 10:08 · GPT-6.3 Astra (ses_d6d3526e3ffePhtIMwpSeB01a6)

Confirmed native Windows ordinary editing, no Windows elevation. Shared service discovery now uses the lifecycle filesystem gate and checks host database sessions against the live API, including update time to catch a diverged copy. Verified 30 recent top-level sessions against the shared service, 29 complete and 1 older partial catalog. An isolated OpenCode 2.6.3 service with authenticated OpenChamber returned the current Astra reconstruction and recorded baseline after restarting OpenChamber independently. A real open, save, reopen and stale save preserved the historical instructions. Review caught Windows file ACL inheritance and the packaged desktop origin. Windows now writes through the checked file handle, with best-effort rollback. Native Windows UAT remains required. Browser validation identified a separate missing action in compact instruction rows.

### 2026-12-20 10:15 · GPT-6.3 Astra (ses_d6d3526e3ffePhtIMwpSeB01a6)

The native transcript now exposes the edit action for file-backed instruction rows. Verified on the isolated shared service through Chromium: desktop and hosted mobile showed the startup record, the current reconstruction and later updates. Both opened the current file. Desktop saved the edited text on disk and kept the recorded text unchanged. The dev proxy rewrites Host; its exception requires dev mode, a loopback UI origin and same-origin fetch metadata. Server and UI type checks, focused lint, 43 viewer/editor tests and 9 service lifecycle tests passed. Native Windows UAT and user acceptance pending. The separate markup comparison still reports 23 pre-existing failures. Approx. 1160 lines added including 350 test lines, 120 guards and 249 bundled template lines. No deployment or policy changes.

### 2026-12-20 10:15 · GPT-6.3 Astra (ses_d6d3526e3ffePhtIMwpSeB01a6)

Set status=review.

### 2026-12-20 12:33 · GPT-6.3 Astra (openai/gpt-6.3-astra, ses_d6c953c06ffeIJS4SN4OkwP6gW)

The supervisor kept the swap at the 12:33:25 UTC deadline on 2026-12-20. The swap wrapper and supervisor both exited 0. No recovery was needed.

All probes passed throughout the 7-minute window. At the deadline, local OpenChamber :3096 returned HTTP 200 in 4 ms. Direct shared OpenCode passed in 78 ms. Public OpenChamber returned HTTP 200 in 110 ms and was report-only.

The log does not confirm that OpenChamber itself stayed connected to the authenticated daemon port. Verify that connection separately. Browser UAT remains: reopen a session, check startup AGENTS.md and instruction reconstruction, then open Edit current file.

### 2026-12-20 13:39 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Jeeves report: checked the installed reader and current resolver with the shared daemon for the supplied session. Verified 7 recorded rows, custom agent prompt, accepted file reference and UI schemas. Both editing settings enabled. Unauthenticated route requests return 401 as expected. Actual authenticated browser responses not observed. Recheck after a full reload, collecting only HTTP status and status/reason/source if still unavailable.

### 2026-12-20 15:49 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar reports the edit problem persists in the Jeeves session after the UI swap. Viewer layout acceptance does not resolve this issue.

### 2026-12-20 16:17 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

The supplied screenshots isolate the failure to privilege handling, not the viewer. An isolated authenticated browser now opens /opt/AGENTS.md through the elevated file helper. Production activation and user validation remain under OCH-078.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar accepted the work and requested closure of all remaining tickets in the batch.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
