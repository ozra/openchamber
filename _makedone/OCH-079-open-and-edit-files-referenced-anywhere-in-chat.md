---
status: review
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
