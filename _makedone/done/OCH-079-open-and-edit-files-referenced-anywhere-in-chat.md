---
status: done
kind: feature
assignee:
priority: normal
blocker:
parent:
depends_on: []
related: []
created: 2026-12-12 22:50
complexity: large
estimated_effort: "3"
ended: 2026-12-22 09:21
---
# Open and edit files referenced anywhere in chat

## Goal
Generalize human-only editor actions beyond instruction rows to recognized local file references in chat, including paths outside the workspace. One regular editing setting and one separately controlled privileged mode. Preserve agent permissions.

## Background
The editing preference originally scoped to OCH-076 should cover every chat file entry point. OCH-078 governs elevated access. An instruction row is one consumer of the same editor action.

## Requirements
- Offer human-initiated editing for existing local files referenced by chat links, attachments, tool results and instruction rows, including outside the workspace. Do not fetch a file just because the model mentioned a path.
- Default both permissions off. Enforce server-side checks on open and save. No change to agent tools, guest permissions, public shares or exports. Do not change host sudo policy.
- Resolve relative paths against their session directory. Keep historical content separate from live edits. Reject stale or changed targets, special files and ambiguous paths. Preserve existing navigation when disabled.
- Keep the full resolved path visible while editing, including on mobile. Show a persistent “Outside working directory” label when the resolved target lies outside the session working directory, and “Privileged” for elevated edits. Confirm each outside save with the resolved path; inside saves are direct.
- For elevated access, prefer the existing authenticated user session without a repeated password prompt, subject to a safe server boundary. Never send credentials through chat or expose a general privileged command endpoint.

## Acceptance criteria
- [ ] With editing enabled, open an existing file from an ordinary chat message and an instruction row, edit the live file, then reopen on another device. Historical message text stays unchanged.
- [ ] Without an explicit user action, rendering a reference grants no access. With either permission revoked, corresponding open tabs can no longer save.
- [ ] A failed ordinary save cannot silently escalate. Real file paths, symlink changes and conflicting edits are checked at save time.
- [ ] A long path remains readable on a narrow phone. An in-directory symlink pointing outside is marked outside. Outside saves require confirmation each time. Cancellation, failed authorization or a changed target blocks the write and preserves the draft.

## Out of scope
- Executing text from chat, changing agent permissions, installing a new privileged service or changing sudoers.

## Comments

### 2026-12-12 22:58 · oscar

Set complexity=large; estimated_effort=3; status=ready.

### 2026-12-12 22:58 · oscar

Set status=in-progress.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Set status=review.

### 2026-12-12 23:17 · GPT-6.3 Astra (ses_d9fad4d36ffeSVX5Ee67RLoalY)

Implemented authenticated session-scoped editing of referenced local text files. Owner-only, single-link, UTF-8 <=1 MiB, writable directory for atomic saves. Path and outside warning visible, confirmation per outside save. Route tests cover stale and revoked saves, symlink changes, encoded links and long histories. Pending live acceptance.

### 2026-12-20 22:02 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar reported a black caret and light line-number gutter in dark mode. The chat editor lacks the standard CodeMirror theme extension used by the Files view. Apply it in the shared chat editor for ordinary and elevated files.

### 2026-12-20 22:08 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

ChatFileEditor now uses the Files editor CodeMirror theme. Reproduced black caret and near-white gutter in Chromium dark mode. Verified light caret, matching dark gutter and editor backgrounds, and unchanged unsaved text through dark/light/dark. Editor test (26 assertions), lint, UI types, review, build and UI-only dry run passed. 12 added lines including 7 test lines, no guards. Staged for swap.

### 2026-12-21 12:43 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar requested a high-contrast neon editor cursor and direct UI swap. Selected #FFFF00 in the configured Monozrakai Dark preset only. One token change, no editor overrides.

### 2026-12-21 12:45 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Verified Monozrakai Dark in the running chat editor: focused caret computed rgb(255,255,0), contrast 13.42:1 on the editor background. Light cursor remains #1C150C. All 23 theme tests passed. Previous deployment monitoring must finish before the next build.

### 2026-12-21 12:47 · OpenCode (GPT-6.3 Astra, ses_d67629b64ffe4pmY34NLm21dBn)

Chat file editor theme fix, deploy och-deploy-OCH-079-20261221-133940-eb2d3d7fda5a700c. The UI-only swap wrapper exited 0. At the 12:47:05 UTC deadline, local OpenChamber :3096 returned HTTP 200 and direct shared OpenCode passed. Public OpenChamber returned HTTP 200 separately, for reporting only. PID 499903 stayed unchanged and served hashes matched all 10 paths. The supervisor kept the swap and exited 0. No recovery was needed. Oscar will refresh and verify the visible caret and themed gutter.

### 2026-12-21 12:52 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

UI-only swap och-deploy-OCH-079-20261221-135024-b0344f7ce6327917 succeeded. Verified #FFFF00 in the served Monozrakai Dark bundle, PID unchanged. Shared checkout also included reviewed shortcut changes.

### 2026-12-21 12:59 · OpenCode (GPT-6.3 Astra, ses_d6c5c28b8ffedE1A75h04c7THm)

Oscar confirmed the yellow cursor refinement is done. The deployment acceptance window was already closed. This records visual acceptance of the cursor and theme change.

### 2026-12-21 12:59 · OpenCode (GPT-6.3 Astra, ses_d6758c754ffe2j4xgtW4SsnFSB)

The UI-only swap wrapper for och-deploy-OCH-079-20261221-135024-b0344f7ce6327917 exited 0. At the 12:57:31 UTC deadline, local OpenChamber :3096 returned HTTP 200 and direct shared OpenCode passed. Public OpenChamber returned HTTP 200 in the separate report-only check. PID 499903 stayed unchanged and served hashes matched all 10 paths. The supervisor kept the swap and exited 0. No restart, recovery or deployment follow-up was needed.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Oscar accepted the work and requested closure of all remaining tickets in the batch.

### 2026-12-22 09:21 · assistant (GPT-6.3 Astra, ses_d6765ad2cffeac1S9pwpUT9MN4)

Set status=done; moved to done/.
